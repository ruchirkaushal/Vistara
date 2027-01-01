import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { rupees, type EventSummary, type SectionSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";
import VenueStage, { type SeatRef } from "../components/VenueStage.tsx";
import SeatPicker from "../components/SeatPicker.tsx";
import { useBasket } from "../booking.tsx";
import { EmptyState, ErrorState, Skeleton } from "../components/States.tsx";

export default function Event() {
  const { id } = useParams();
  const event = useApi<{ event: EventSummary }>(`/events/${id}`);
  const secs = useApi<{ sections: SectionSummary[] }>(`/events/${id}/sections`);
  const [open, setOpen] = useState<string[]>([]);
  const [seen, setSeen] = useState<{ section: string; label: string } | null>(null);
  const [focus, setFocus] = useState<SeatRef | null>(null);
  const e = event.data?.event;
  const basketApi = useBasket();

  if (event.error) return <div className="section shell"><ErrorState title="We could not load this event" onRetry={event.reload}>{event.error}</ErrorState></div>;
  if (!e) return <div className="section shell" aria-busy="true"><Skeleton lines={4} height={28} label="Loading event" /><span className="skel" style={{ height: 260 }} /></div>;

  const sections = secs.data?.sections;

  return (
    <>
      <div className="eventhead">
        <div className="shell eventhead-row">
          <div>
            <p className="eventhead-comp">{e.competition}{e.subtitle ? ` · ${e.subtitle}` : ""}</p>
            <h1>{e.title}</h1>
            <p>{e.when} · {e.venue}, {e.city}</p>
            <p>Entrance: {e.entrance}</p>
            {e.onSale && <p className="eventhead-price">Seats from {rupees(e.fromPrice)}</p>}
          </div>
        </div>
      </div>
      <div className="section shell">
        {!e.onSale ? <EmptyState title="Tickets are not on sale" action={<Link className="btn btn-dark" to="/events">See other events</Link>}>This event is {e.status === "cancelled" ? "cancelled" : "no longer on sale"}.</EmptyState> : (
          <>
            <Steps at={1} />
            <h2 className="pick-h">Pick your seat in 3D</h2>
            <div className="venue-page embedded-wrap"><VenueStage event={e} id={e.id} embedded basketApi={basketApi} focus={focus} onFocus={(section, label) => { setSeen({ section, label }); setOpen((o) => (o.includes(section) ? o : [...o, section])); }} /></div>
            <h2 className="pick-h">Or choose from a list</h2>
            {secs.error ? <ErrorState title="We could not load the blocks" onRetry={secs.reload}>{secs.error}</ErrorState>
              : !sections ? <div className="blocks-skel" aria-busy="true"><span className="sr-only" role="status">Loading blocks…</span>{Array.from({ length: 6 }, (_, i) => <span key={i} className="skel" style={{ height: 84 }} />)}</div>
              : !sections.length ? <EmptyState title="No blocks listed yet">Use the 3D view above instead.</EmptyState>
              : <SeatPicker eventId={e.id} sections={sections} basketApi={basketApi} open={open} seen={seen}
                  onToggle={(code) => setOpen((o) => (o.includes(code) ? o.filter((c) => c !== code) : [...o, code]))}
                  onSeat={(section, label) => { setSeen({ section, label }); setFocus({ section, label, n: Date.now() }); }} />}
          </>
        )}
      </div>
    </>
  );
}
