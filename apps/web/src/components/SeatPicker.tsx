import { useEffect, useRef, useState } from "react";
import { rupees, type SeatMap, type SectionSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import { MAX_SEATS, useBasket, useHold, useLiveSeats } from "../booking.tsx";
import { ErrorState, Skeleton } from "./States.tsx";

type Props = {
  eventId: string;
  sections: SectionSummary[];
  basketApi: ReturnType<typeof useBasket>;
  open: string[];
  onToggle: (code: string) => void;
  /** seat the 3D view is looking at, so it can be ringed in the list */
  seen: { section: string; label: string } | null;
  /** called after a seat is added, so the 3D view can show it */
  onSeat: (section: string, label: string) => void;
};

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export default function SeatPicker({ eventId, sections, basketApi, open, onToggle, seen, onSeat }: Props) {
  const [hidden, setHidden] = useState(false);
  const { by } = basketApi;
  const groups = [...new Set(sections.map((s) => s.group))];
  const seatsOf = (codes: string[]) => codes.map((c) => <BlockSeats key={c} eventId={eventId} code={c} basketApi={basketApi} seen={seen} onSeat={onSeat} onClose={() => onToggle(c)} />);
  return (
    <div className="picker">
      <div className="blocksbox">
        <div className="blocksbox-head">
          <h3>All {sections.length} blocks</h3>
          <button type="button" className="linkbtn" aria-expanded={!hidden} onClick={() => setHidden(!hidden)}>{hidden ? "Show blocks" : "Hide blocks"}</button>
        </div>
        {!hidden && groups.map((g) => (
          <div key={g} className="blkgroup">
            <h4>{g}</h4>
            <ul className="blkchips">
              {sections.filter((s) => s.group === g).sort((a, b) => natural(a.code, b.code)).map((s) => {
                const mine = (by[s.code]?.length ?? 0) > 0;
                return (
                  <li key={s.code}>
                    <button type="button" className={"blkchip" + (open.includes(s.code) ? " on" : "") + (mine ? " has" : "") + (!s.free ? " soldout" : "")}
                      aria-expanded={open.includes(s.code)}
                      aria-label={`Block ${s.code}, ${rupees(s.minPrice)}${s.maxPrice > s.minPrice ? ` to ${rupees(s.maxPrice)}` : ""}, ${s.free ? `${s.free} seats free` : "sold out"}${mine ? `, ${by[s.code].length} selected` : ""}`}
                      title={`${rupees(s.minPrice)}${s.maxPrice > s.minPrice ? ` – ${rupees(s.maxPrice)}` : ""} · ${s.free ? `${s.free} free` : "sold out"}`}
                      onClick={() => onToggle(s.code)}>{s.code}</button>
                  </li>
                );
              })}
            </ul>
            {/* the seats open right under the area of the chosen block */}
            {seatsOf(open.filter((c) => sections.some((s) => s.group === g && s.code === c)).sort(natural))}
          </div>
        ))}
        {hidden && seatsOf([...open].sort(natural))}
        {!open.length && <p className="hint">Choose a block to see its seats, or tap a seat in the 3D view.</p>}
      </div>
    </div>
  );
}

function BlockSeats({ eventId, code, basketApi, seen, onSeat, onClose }: { eventId: string; code: string; basketApi: ReturnType<typeof useBasket>; seen: Props["seen"]; onSeat: Props["onSeat"]; onClose: () => void }) {
  const map = useApi<SeatMap>(`/events/${eventId}/sections/${encodeURIComponent(code)}`);
  const { toggle, drop, by } = basketApi;
  const mineHere = by[code] ?? [];
  const hold = useHold(eventId, { section: code, seats: mineHere });
  const [msg, setMsg] = useState("");
  useLiveSeats(eventId, (m) => {
    if (m.section !== code) return;
    if (m.state === "taken") drop(m.seats, code);
    map.reload();
  });
  const seenRef = useRef<HTMLButtonElement | null>(null);
  const seenLabel = seen?.section === code ? seen.label : "";
  useEffect(() => {
    // keep the seat the 3D view is on in sight inside the list, without moving the page
    const el = seenRef.current, box = el?.closest(".seat-scroll") as HTMLElement | null;
    if (!el || !box) return;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.left < b.left || r.right > b.right) box.scrollLeft += r.left - b.left - b.width / 2 + r.width / 2;
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 2 + r.height / 2;
  }, [seenLabel, map.data]);

  if (map.error) return <ErrorState title="We could not load these seats" onRetry={map.reload}>{map.error}</ErrorState>;
  if (!map.data) return <div aria-busy="true"><Skeleton lines={2} height={28} label="Loading seats" /><span className="skel" style={{ height: 220 }} /></div>;

  const n = mineHere.length;
  const pick = (label: string, price: number) => {
    const has = mineHere.some((p) => p.label === label);
    if (!has && n >= MAX_SEATS) { setMsg(`You already have ${MAX_SEATS} seats, the most for one order. Tap a green seat to unselect it.`); return; }
    setMsg("");
    toggle(code, { label, price });
    if (!has) onSeat(code, label);
  };

  return (
    <div className="blockseats panel">
      <div className="seat-top">
        <h3 className="blockseats-h">{map.data.section.name}</h3>
        <button type="button" className="linkbtn" onClick={onClose} aria-label={`Close block ${code}`}>Close</button>
        <p className={"seat-count" + (n >= MAX_SEATS ? " full" : "")} role="status">{n} of {MAX_SEATS} seats selected</p>
        <ul className="seat-key" aria-label="Seat key">
          <li><span className="seat free" aria-hidden="true" />Free</li>
          <li><span className="seat picked" aria-hidden="true">✓</span>Selected</li>
          <li><span className="seat taken" aria-hidden="true" />Taken</li>
        </ul>
      </div>
      <p className="hint">Tap a seat to select it. The 3D view above shows it from that seat. Tap a green seat to unselect it. You can keep several blocks open; each one has its own button to pay.</p>
      {msg && <p className="note error" role="alert">{msg}</p>}
      <div className="seat-scroll" role="region" aria-label="Seat map. Scroll sideways to see all seats." tabIndex={0}>
        <div className="pitchline">Front row is at the top</div>
        {map.data.rows.map((row) => (
          <div className="srow" key={row.label} role="group" aria-label={`Row ${row.label}, ${rupees(row.price)} a seat`}>
            <span className="srow-head"><b>{row.label}</b><span>{rupees(row.price)}</span></span>
            {row.seats.map((s) => {
              const free = s.status === "free";
              const picked = mineHere.some((p) => p.label === s.label);
              const looked = s.label === seenLabel;
              return (
                <button key={s.label} type="button" ref={looked ? seenRef : undefined}
                  className={"seat" + (picked ? " picked" : free ? " free" : " taken") + (looked ? " seen" : "")}
                  disabled={!free && !picked} aria-pressed={free || picked ? picked : undefined}
                  aria-label={`Row ${row.label} seat ${s.number}, ${rupees(s.price)}, ${picked ? "selected" : !free ? "taken" : "available"}${looked ? ", shown in 3D" : ""}`}
                  onClick={() => pick(s.label, s.price)}>{picked ? "✓" : s.number}</button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="blockfoot" role="group" aria-label={`Seats chosen in block ${code}`}>
        <div className="blockfoot-sum" aria-live="polite">
          <b>{n} {n === 1 ? "seat" : "seats"} · {rupees(hold.total)}</b>
          <span className="hint">in block {code}, plus booking fee</span>
          {hold.error && <span className="err" role="alert">{hold.error}</span>}
        </div>
        <button type="button" className="btn btn-gold" disabled={!n || hold.busy} onClick={hold.hold}>{hold.label}</button>
      </div>
    </div>
  );
}
