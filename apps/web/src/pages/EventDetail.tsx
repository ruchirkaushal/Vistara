import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { rupees, type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import EventCarousel from "../components/EventCarousel.tsx";
import { EmptyState, ErrorState, Skeleton } from "../components/States.tsx";
import { DIRECTIONS, DURATION, sportNoun } from "../components/terms.ts";
import TermsDialog from "../components/TermsDialog.tsx";
import { coverFor } from "../components/venueStill.ts";

const SPORT: Record<string, string> = { football: "Football", cricket: "Cricket", motorsport: "F4 racing", concert: "Concert" };
const IST = "Asia/Kolkata";

function about(e: EventSummary): string[] {
  const kind = e.category === "motorsport" ? "race day" : "match";
  const first = e.category === "motorsport"
    ? `${e.title} at ${e.venue}, ${e.city}. ${e.competition} brings single-seater racing to the grandstands.`
    : `${e.title} at ${e.venue}, ${e.city}, in the ${e.competition}.`;
  return [
    first,
    `Pick your seat on a 3D map of the ground and see the view before you book. Entrance for this ${kind}: ${e.entrance}.`,
    `Seats are held for 10 minutes while you pay. Your tickets arrive on screen and by email as QR codes.`,
  ];
}

export default function EventDetail() {
  const { id } = useParams();
  const event = useApi<{ event: EventSummary }>(`/events/${id}`);
  const all = useApi<{ events: EventSummary[] }>("/events");
  const [more, setMore] = useState(false);
  const [terms, setTerms] = useState(false);
  const [shared, setShared] = useState("");
  const e = event.data?.event;

  if (event.error) return <div className="section shell"><ErrorState title="We could not load this event" onRetry={event.reload}>{event.error}</ErrorState></div>;
  if (!e) return <div className="section shell" aria-busy="true"><Skeleton lines={4} height={28} label="Loading event" /><span className="skel" style={{ height: 320 }} /></div>;

  const start = new Date(e.startsAt);
  const date = start.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: IST });
  const time = start.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: IST }).toUpperCase();
  const paras = about(e);
  const others = (all.data?.events ?? []).filter((x) => x.id !== e.id).sort((a, b) => Number(b.category === e.category) - Number(a.category === e.category));
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: e.title, url });
      else { await navigator.clipboard.writeText(url); setShared("Link copied"); setTimeout(() => setShared(""), 2500); }
    } catch { /* cancelled */ }
  };
  const maps = DIRECTIONS[e.category];

  return (
    <div className="section shell evd">
      <div className="evd-grid">
          <header className="evd-top"><div className="evd-head">
            <h1>{e.title}</h1>
            <button type="button" className="evd-share" onClick={share} aria-label="Share this event">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6" /><circle cx="6" cy="12" r="2.6" /><circle cx="18" cy="19" r="2.6" /><path d="m8.3 10.8 7.4-4.3M8.3 13.2l7.4 4.3" /></svg>
            </button>
            <span className="sr-only" role="status">{shared}</span>
          </div>
          <p className="evd-sub">{SPORT[e.category] ?? e.category} · {e.competition}{e.subtitle ? ` · ${e.subtitle}` : ""}</p></header>
        <div className="evd-main">
          <img className="evd-poster" src={coverFor(e.title, e.category)} alt={`${e.title} poster`} width="1200" height="675" />

          <section aria-labelledby="ev-about">
            <h2 id="ev-about">About the event</h2>
            <div className="evd-about">
              {(more ? paras : paras.slice(0, 1)).map((t) => <p key={t}>{t}</p>)}
              <button type="button" className="linkbtn" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Read less" : "Read more"}</button>
            </div>
          </section>

          <section aria-labelledby="ev-mt">
            <h2 id="ev-mt">Your tickets</h2>
            <p className="evd-mt">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10 18.5h4M9 7h6v6H9z" /></svg>
              <span><b>Tickets on your phone</b>Show the QR code at the gate. Each code scans once.</span>
            </p>
          </section>

          <h2 className="evd-terms"><button type="button" onClick={() => setTerms(true)} aria-haspopup="dialog">Terms &amp; Conditions <span aria-hidden="true">›</span></button></h2>
          <TermsDialog open={terms} onClose={() => setTerms(false)} event={e} />
        </div>

        <aside className="evd-side" aria-label="Event details and booking">
          <div className="evd-box">
            <ul className="evd-facts">
              <li><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg><span>{date}</span></li>
              <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg><span>{time}</span></li>
              <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" /></svg><span>{DURATION[e.category] ?? "See ticket"}</span></li>
              <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3" /><path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 6a3 3 0 0 1 0 6M18 14c2 .5 3 2.3 3 5" /></svg><span>All ages · tickets from age 3</span></li>
              <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h9M8.5 3v2M6 5c.5 4 3 7 6 8.5M12 5c-.5 4-3.500 7-7 8.500M13 20l4-9 4 9M14.300 17h5.400" /></svg><span>English, Hindi</span></li>
              <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21Z" /><circle cx="12" cy="9.500" r="2.500" /></svg><span>{e.venue}, {e.city} {maps && <a className="evd-dir" href={maps} target="_blank" rel="noreferrer" aria-label={`Directions to ${e.venue} (opens in a new tab)`}>Directions</a>}</span></li>
            </ul>
            <div className="evd-buy">
              {e.onSale ? (
                <>
                  <p className="evd-price"><b>{rupees(e.fromPrice)}</b> onwards</p>
                  <Link className="btn btn-gold" to={`/events/${e.id}/tickets`}>Book now</Link>
                </>
              ) : <EmptyState title="Tickets are not on sale">{e.status === "cancelled" ? "This event is cancelled." : "This event is no longer on sale."}</EmptyState>}
            </div>
          </div>
        </aside>
      </div>

  {others.length > 0 && (
        <section aria-labelledby="ev-more" className="evd-more">
          <h2 id="ev-more">You may also like</h2>
          <p className="hint">Other {sportNoun(e.category) === "events" ? "events" : "fixtures"} to book</p>
          <EventCarousel events={others} max={3} label="You may also like" />
        </section>
      )}
    </div>
  );
}
