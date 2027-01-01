import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { rupees, seatText, type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import { MAX_SEATS, Summary, useBasket, useHold, useLiveSeats } from "../booking.tsx";
import Steps from "../components/Steps.tsx";
import PayBar from "../components/PayBar.tsx";
import { ErrorState, Skeleton } from "../components/States.tsx";

const WAIT_MS = 25000;

export default function Venue3D() {
  const { id = "" } = useParams();
  const ev = useApi<{ event: EventSummary }>(`/events/${id}`);
  const event = ev.data?.event;
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false); // real full screen
  const [pseudo, setPseudo] = useState(false); // fixed-position fallback (iOS)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const nav = useNavigate();
  const { basket, toggle, drop } = useBasket();
  const hold = useHold(id, basket);
  const isFull = full || pseudo;

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("venue-locked", pseudo);
    if (!pseudo) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPseudo(false);
    addEventListener("keydown", esc);
    return () => { removeEventListener("keydown", esc); document.body.classList.remove("venue-locked"); };
  }, [pseudo]);
  useEffect(() => { document.title = event ? `3D seats: ${event.title} | VISTARA` : "3D seats | VISTARA"; }, [event]);

  const toggleFull = async () => {
    if (pseudo) return setPseudo(false);
    if (document.fullscreenElement) return void document.exitFullscreen();
    const el = stage.current;
    try {
      if (!el?.requestFullscreen) throw new Error("none");
      await el.requestFullscreen();
    } catch { setPseudo(true); }
  };
  const goBack = async () => {
    setPseudo(false);
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    nav(`/events/${id}`);
  };

  // loading -> ready when the venue says so; failed after WAIT_MS
  useEffect(() => {
    if (!event) return;
    setStatus("loading");
    const t = setTimeout(() => setStatus((s) => (s === "loading" ? "failed" : s)), WAIT_MS);
    return () => clearTimeout(t);
  }, [event, attempt]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "vistara:ready") setStatus("ready");
      if (e.data?.type === "vistara:failed") setStatus("failed");
      if (e.data?.type === "vistara:pick") toggle(e.data.section, { label: e.data.label, price: e.data.price });
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  });
  useLiveSeats(id, (m) => {
    frame.current?.contentWindow?.postMessage({ type: "vistara:seats", ...m }, location.origin);
    if (m.state === "taken" && m.section === basket.section) drop(m.seats);
  });
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (ev.error) return <div className="section shell"><ErrorState title="We could not open this event" onRetry={ev.reload}>{ev.error} <Link to="/events">See all events</Link></ErrorState></div>;
  if (!event) return <div className="section shell"><Skeleton lines={4} height={28} label="Loading the event" /></div>;

  const backLabel = `Back to ${event.title}`;
  const n = basket.seats.length;
  return (
    <div className="section venue-page">
      <div className="shell venue-head">
        <Steps at={2} />
        <div className="venue-title"><h1>{event.title}</h1></div>
      </div>
      <div className={"venue-stage" + (pseudo ? " pseudo-full" : "")} ref={stage}>
        <div className="venue-actions">
          {!isFull && <Link className="btn venue-btn" to={`/events/${id}`}>List view</Link>}
          {isFull && <button type="button" className="btn venue-btn" onClick={goBack}>← {backLabel}</button>}
          <button type="button" className="btn venue-btn" aria-pressed={isFull} onClick={toggleFull}>{isFull ? "Exit full screen" : "Full screen"}</button>
        </div>
        <div className="venue-view">
          <iframe key={attempt} ref={frame} className="venue-frame" title={`3D view of ${event.venue}. Use the list view if you prefer a keyboard.`}
            src={`/venues/${event.viewer}?event=${encodeURIComponent(id)}&title=${encodeURIComponent(event.title)}`} />
          {status === "loading" && (
            <div className="venue-cover" role="status" aria-busy="true">
              <span className="spin" aria-hidden="true" /><p>Loading the stadium…</p><small>This can take a few seconds on a phone.</small>
            </div>
          )}
          {status === "failed" && (
            <div className="venue-cover" role="alert">
              <h2>The 3D view did not load</h2>
              <p>Your connection may be slow, or this device cannot draw 3D. You can still pick your seats.</p>
              <button type="button" className="btn btn-dark" onClick={retry}>Retry</button>
              <Link className="btn btn-light" to={`/events/${id}`}>Pick seats from a list instead</Link>
            </div>
          )}
        </div>
        <PayBar className="venue-pay" count={n} total={rupees(hold.total)} label={hold.label} busy={hold.busy} disabled={!n} onClick={hold.hold}>
          {n > 0 && (
            <span className="chips">
              {basket.seats.map((s) => (
                <button key={s.label} type="button" className="chip-rm" aria-label={`Remove seat ${seatText(s.label)}, block ${basket.section}`} onClick={() => toggle(basket.section, s)}>
                  {seatText(s.label)} ✕
                </button>
              ))}
            </span>
          )}
          {n >= MAX_SEATS && <span className="hint-dark" role="status">{MAX_SEATS} seats is the most for one order.</span>}
          {!n && <span className="hint-dark">Tap a seat in the view, then "Add this seat".</span>}
          {hold.error && <span className="err-dark" role="alert">{hold.error}</span>}
        </PayBar>
      </div>
      <div className="venue-below shell">
        <Link className="btn btn-ghost" to={`/events/${id}`}>← {backLabel}</Link>
        <Summary eventId={id} basket={basket} bar={false} onRemove={(s) => toggle(basket.section, s)} />
      </div>
    </div>
  );
}
