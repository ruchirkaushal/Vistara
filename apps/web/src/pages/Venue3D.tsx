import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import { Summary, useBasket, useLiveSeats } from "../booking.tsx";
import Steps from "../components/Steps.tsx";

export default function Venue3D() {
  const { id = "" } = useParams();
  const event = useApi<{ event: EventSummary }>(`/events/${id}`).data?.event;
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const nav = useNavigate();
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen());
  const goBack = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    nav(`/events/${id}`);
  };
  const { basket, toggle, drop } = useBasket();

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== "vistara:pick") return;
      toggle(e.data.section, { label: e.data.label, price: e.data.price });
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  });
  useLiveSeats(id, (m) => {
    frame.current?.contentWindow?.postMessage({ type: "vistara:seats", ...m }, location.origin);
    if (m.state === "taken" && m.section === basket.section) drop(m.seats);
  });

  if (!event) return <div className="section shell"><p>Loading…</p></div>;
  const backLabel = `Back to ${event.title}`;
  return (
    <div className="section venue-page">
      <div className="shell"><Steps at={2} /></div>
      <div className="section-head shell">
        <h1>{event.title}</h1>
        <p><Link to={`/events/${id}`}>List view</Link></p>
      </div>
      <div className="venue-stage" ref={stage}>
        <iframe ref={frame} className="venue-frame" title={`3D view of ${event.venue}`}
          src={`/venues/${event.viewer}?event=${encodeURIComponent(id)}&title=${encodeURIComponent(event.title)}`} />
        <div className="venue-actions">
          {full && <button className="btn venue-btn" onClick={goBack}>← {backLabel}</button>}
          <button className="btn venue-btn" onClick={toggleFull}>{full ? "Exit full screen" : "Full screen"}</button>
        </div>
      </div>
      <div className="venue-below shell">
        <Link className="btn btn-ghost" to={`/events/${id}`}>← {backLabel}</Link>
        <Summary eventId={id} basket={basket} onRemove={(s) => toggle(basket.section, s)} />
      </div>
    </div>
  );
}
