import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { rupees, seatText } from "@vistara/shared";
import { api } from "./api.ts";
import PayBar from "./components/PayBar.tsx";

export type Pick = { label: string; price: number };
export type Basket = { section: string; seats: Pick[] };
export const MAX_SEATS = 10;

export function useBasket(initial = "") {
  // Seats are kept per block, because a hold is for one block. `basket` is the block touched last.
  const [st, setSt] = useState<{ current: string; by: Record<string, Pick[]> }>({ current: initial, by: {} });
  const basket: Basket = { section: st.current, seats: st.by[st.current] ?? [] };
  const toggle = (section: string, seat: Pick) =>
    setSt((s) => {
      const cur = s.by[section] ?? [];
      const next = cur.some((x) => x.label === seat.label) ? cur.filter((x) => x.label !== seat.label) : cur.length >= MAX_SEATS ? cur : [...cur, seat];
      return { current: section, by: { ...s.by, [section]: next } };
    });
  const drop = (labels: string[], section = st.current) =>
    setSt((s) => ({ ...s, by: { ...s.by, [section]: (s.by[section] ?? []).filter((x) => !labels.includes(x.label)) } }));
  return { basket, toggle, drop, by: st.by };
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

// Holding the chosen seats: shared by the panel, the phone bar and the 3D page bar.
export function useHold(eventId: string, basket: Basket, onTaken?: () => void) {
  const go = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const total = basket.seats.reduce((a, s) => a + s.price, 0);
  const n = basket.seats.length;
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
  const label = busy ? "Holding seats…" : n ? `Hold ${n} ${n === 1 ? "seat" : "seats"} and pay ${rupees(total)}` : "Pick a seat to continue";
  return { hold, busy, error, total, n, label };
}

// bar=true: on phones a fixed bar carries the total and the button, the panel keeps the list.
// bar=false: the page draws its own bar (3D view), so the panel is only the list.
export function Summary({ eventId, basket, onRemove, onTaken, bar = true }: { eventId: string; basket: Basket; onRemove: (s: Pick) => void; onTaken?: () => void; bar?: boolean }) {
  const { hold, busy, error, total, n, label } = useHold(eventId, basket, onTaken);
  useEffect(() => {
    if (!bar) return;
    document.body.classList.add("has-paybar");
    return () => document.body.classList.remove("has-paybar");
  }, [bar]);
  return (
    <>
      <div className="panel">
        <h3>Your seats</h3>
        {!n && <p className="hint">Pick up to {MAX_SEATS} seats from one block.</p>}
        {basket.seats.map((s) => (
          <div className="line" key={s.label}>
            <span>Block {basket.section}, {seatText(s.label)}</span>
            <b>{rupees(s.price)}<button type="button" className="rm" aria-label={`Remove seat ${seatText(s.label)}, block ${basket.section}`} onClick={() => onRemove(s)}>✕</button></b>
          </div>
        ))}
        {n > 0 && <p><b>{rupees(total)}</b> <span className="hint">plus booking fee</span></p>}
        {n >= MAX_SEATS && <p className="hint" role="status">{MAX_SEATS} seats is the most for one order.</p>}
        {bar
          ? <button className="btn btn-gold desk-only" disabled={!n || busy} onClick={hold}>{busy ? "Holding…" : n ? `Hold ${n} ${n === 1 ? "seat" : "seats"} and pay` : "Hold seats and pay"}</button>
          : null}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      {bar && <PayBar className="mobile-only" count={n} total={rupees(total)} label={label} busy={busy} disabled={!n} onClick={hold} />}
    </>
  );
}
