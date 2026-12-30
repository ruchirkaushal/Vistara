import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { rupees, seatText } from "@vistara/shared";
import { api } from "./api.ts";

export type Pick = { label: string; price: number };
export type Basket = { section: string; seats: Pick[] };
export const MAX_SEATS = 10;

export function useBasket(initial = "") {
  const [basket, setBasket] = useState<Basket>({ section: initial, seats: [] });
  // one order holds seats from one block; picking in another block starts again
  const toggle = (section: string, seat: Pick) =>
    setBasket((b) => {
      if (b.section !== section) return { section, seats: [seat] };
      if (b.seats.some((s) => s.label === seat.label)) return { section, seats: b.seats.filter((s) => s.label !== seat.label) };
      return b.seats.length >= MAX_SEATS ? b : { section, seats: [...b.seats, seat] };
    });
  const drop = (labels: string[]) => setBasket((b) => ({ ...b, seats: b.seats.filter((s) => !labels.includes(s.label)) }));
  return { basket, toggle, drop };
}

// seats other people take or free while this page is open
export function useLiveSeats(eventId: string, onChange: (m: { section: string; seats: string[]; state: "taken" | "free" }) => void) {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    // Without a live connection (serverless hosting) look for changes every few seconds instead.
    const poll = () => {
      let before: Map<string, Set<string>> | null = null;
      const check = async () => {
        try {
          const r = await fetch(`/api/events/${eventId}/locks`);
          if (!r.ok) return;
          const now = new Map<string, Set<string>>(Object.entries((await r.json()).taken as Record<string, string[]>).map(([s, l]) => [s, new Set(l)]));
          if (before) {
            for (const [section, seats] of now) {
              const gone = [...seats].filter((x) => !before!.get(section)?.has(x));
              if (gone.length) latest.current({ section, seats: gone, state: "taken" });
            }
            for (const [section, seats] of before) {
              const back = [...seats].filter((x) => !now.get(section)?.has(x));
              if (back.length) latest.current({ section, seats: back, state: "free" });
            }
          }
          before = now;
        } catch { /* try again next time */ }
      };
      void check();
      timer = setInterval(check, 8000);
    };
    const source = new EventSource(`/api/events/${eventId}/live`);
    source.onmessage = (e) => latest.current(JSON.parse(e.data));
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED && !timer) poll();
    };
    return () => {
      source.close();
      clearInterval(timer);
    };
  }, [eventId]);
}

export function Summary({ eventId, basket, onRemove, onTaken }: { eventId: string; basket: Basket; onRemove: (s: Pick) => void; onTaken?: () => void }) {
  const go = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const total = basket.seats.reduce((a, s) => a + s.price, 0);
  const hold = async () => {
    setBusy(true);
    setError("");
    try {
      const { hold } = await api("/holds", "POST", { eventId, section: basket.section, seats: basket.seats.map((s) => s.label) });
      go(`/checkout/${hold.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      onTaken?.();
    }
  };
  return (
    <div className="panel">
      <h3>Your seats</h3>
      {!basket.seats.length && <p className="hint">Pick up to {MAX_SEATS} seats from one block.</p>}
      {basket.seats.map((s) => (
        <div className="line" key={s.label}>
          <span>Block {basket.section}, {seatText(s.label)}</span>
          <b>{rupees(s.price)}<button aria-label="Remove seat" onClick={() => onRemove(s)}>✕</button></b>
        </div>
      ))}
      {basket.seats.length > 0 && <p><b>{rupees(total)}</b> <span className="hint">plus booking fee</span></p>}
      <button className="btn btn-gold" disabled={!basket.seats.length || busy} onClick={hold}>{busy ? "Holding…" : "Hold seats and pay"}</button>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
