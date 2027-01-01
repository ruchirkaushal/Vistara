import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import { Summary, useBasket } from "../booking.tsx";
import Steps from "../components/Steps.tsx";
import VenueStage from "../components/VenueStage.tsx";
import { ErrorState, Skeleton } from "../components/States.tsx";

export default function Venue3D() {
  const { id = "" } = useParams();
  const ev = useApi<{ event: EventSummary }>(`/events/${id}`);
  const event = ev.data?.event;
  const basketApi = useBasket();
  const { basket, toggle } = basketApi;
  useEffect(() => { document.title = event ? `3D seats: ${event.title} | VISTARA` : "3D seats | VISTARA"; }, [event]);

  if (ev.error) return <div className="section shell"><ErrorState title="We could not open this event" onRetry={ev.reload}>{ev.error} <Link to="/events">See all events</Link></ErrorState></div>;
  if (!event) return <div className="section shell"><Skeleton lines={4} height={28} label="Loading the event" /></div>;

  return (
    <div className="section venue-page">
      <div className="shell venue-head">
        <Steps at={2} />
        <div className="venue-title"><h1>{event.title}</h1></div>
      </div>
      <VenueStage event={event} id={id} basketApi={basketApi} />
      <div className="venue-below shell">
        <Link className="btn btn-ghost" to={`/events/${id}`}>← Back to {event.title}</Link>
        <Summary eventId={id} basket={basket} bar={false} onRemove={(s) => toggle(basket.section, s)} />
      </div>
    </div>
  );
}
