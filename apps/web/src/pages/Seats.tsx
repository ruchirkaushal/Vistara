import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { rupees, type SeatMap } from "@vistara/shared";
import { useApi } from "../api.ts";
import { MAX_SEATS, Summary, useBasket, useLiveSeats } from "../booking.tsx";
import Steps from "../components/Steps.tsx";
import ConfirmDialog from "../components/ConfirmDialog.tsx";
import { ErrorState, Skeleton } from "../components/States.tsx";

export default function Seats() {
  const { id = "", code = "" } = useParams();
  const go = useNavigate();
  const map = useApi<SeatMap>(`/events/${id}/sections/${encodeURIComponent(code)}`);
  const { basket, toggle, drop } = useBasket(code);
  const [leaving, setLeaving] = useState(false);
  const [limitMsg, setLimitMsg] = useState("");
  useLiveSeats(id, (m) => {
    if (m.section !== code) return;
    if (m.state === "taken") drop(m.seats);
    map.reload();
  });
  const n = basket.seats.length;

  if (map.error) return <div className="section shell"><ErrorState title="We could not load these seats" onRetry={map.reload}>{map.error}</ErrorState><p><Link to={`/events/${id}/tickets`}>Back to all blocks</Link></p></div>;
  if (!map.data) return (
    <div className="section shell" aria-busy="true">
      <Skeleton lines={2} height={28} label="Loading seats" />
      <span className="skel" style={{ height: 320 }} />
    </div>
  );

  const pick = (label: string, price: number) => {
    const has = basket.seats.some((p) => p.label === label);
    if (!has && n >= MAX_SEATS) { setLimitMsg(`You already have ${MAX_SEATS} seats, the most for one order. Tap a selected seat to unselect it.`); return; }
    setLimitMsg("");
    toggle(code, { label, price });
  };
  const leave = () => (n ? setLeaving(true) : go(`/events/${id}/tickets`));

  return (
    <div className="section shell has-seatbar">
      <Steps at={2} />
      <div className="section-head">
        <h1>{map.data.section.name}</h1>
        <p><a href={`/events/${id}/tickets`} className="btn btn-ghost" onClick={(e) => { e.preventDefault(); leave(); }}>Other blocks</a></p>
      </div>
      <div className="booking">
        <div className="seat-area panel">
          <div className="seat-top">
            <p className={"seat-count" + (n >= MAX_SEATS ? " full" : "")} role="status">{n} of {MAX_SEATS} seats selected</p>
            <ul className="seat-key" aria-label="Seat key">
              <li><span className="seat free" aria-hidden="true" />Free</li>
              <li><span className="seat picked" aria-hidden="true">✓</span>Yours</li>
              <li><span className="seat taken" aria-hidden="true" />Taken</li>
            </ul>
          </div>
          {limitMsg && <p className="note error" role="alert">{limitMsg}</p>}
          <div className="seat-scroll" role="region" aria-label="Seat map. Scroll sideways to see all seats." tabIndex={0}>
            <div className="pitchline">Front row is at the top</div>
            {map.data.rows.map((row) => (
              <div className="srow" key={row.label} role="group" aria-label={`Row ${row.label}, ${rupees(row.price)} a seat`}>
                <span className="srow-head"><b>{row.label}</b><span>{rupees(row.price)}</span></span>
                {row.seats.map((s) => {
                  const free = s.status === "free";
                  const picked = basket.seats.some((p) => p.label === s.label);
                  return (
                    <button key={s.label} type="button" className={"seat" + (picked ? " picked" : free ? " free" : " taken")}
                      disabled={!free} aria-pressed={free ? picked : undefined}
                      aria-label={`Row ${row.label} seat ${s.number}, ${rupees(s.price)}, ${!free ? "taken" : picked ? "selected" : "available"}`}
                      onClick={() => pick(s.label, s.price)}>{picked ? "✓" : s.number}</button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <Summary eventId={id} basket={basket} onRemove={(s) => toggle(code, s)} onTaken={map.reload} />
      </div>
      <ConfirmDialog open={leaving} danger title={`Leave and lose ${n} ${n === 1 ? "seat" : "seats"}?`} confirmLabel="Leave and lose seats" cancelLabel="Stay here"
        onCancel={() => setLeaving(false)} onConfirm={() => { setLeaving(false); go(`/events/${id}/tickets`); }}>
        You have picked {n} {n === 1 ? "seat" : "seats"} in block {code}. Going to another block clears them.
      </ConfirmDialog>
    </div>
  );
}
