import { Link, useParams } from "react-router-dom";
import { rupees, type SeatMap } from "@vistara/shared";
import { useApi } from "../api.ts";
import { Summary, useBasket, useLiveSeats } from "../booking.tsx";
import Steps from "../components/Steps.tsx";

export default function Seats() {
  const { id = "", code = "" } = useParams();
  const map = useApi<SeatMap>(`/events/${id}/sections/${encodeURIComponent(code)}`);
  const { basket, toggle, drop } = useBasket(code);
  useLiveSeats(id, (m) => {
    if (m.section !== code) return;
    if (m.state === "taken") drop(m.seats);
    map.reload();
  });
  if (map.error) return <div className="section shell"><p className="error">{map.error}</p></div>;
  if (!map.data) return <div className="section shell"><p>Loading seats…</p></div>;

  return (
    <div className="section shell">
      <Steps at={2} />
      <div className="section-head">
        <h1>{map.data.section.name}</h1>
        <p><Link to={`/events/${id}`}>Other blocks</Link></p>
      </div>
      <div className="booking">
        <div className="seat-area panel">
          <div className="pitchline">Front row is at the top</div>
          {map.data.rows.map((row) => (
            <div className="row" key={row.label}>
              <span className="row-letter" title={rupees(row.price)}>{row.label}</span>
              {row.seats.map((s) => {
                const picked = basket.seats.some((p) => p.label === s.label);
                return (
                  <button key={s.label} className={"seat" + (picked ? " picked" : "")} disabled={s.status !== "free"}
                    title={`${row.label}${s.number} · ${rupees(s.price)}${s.status === "free" ? "" : " · taken"}`}
                    onClick={() => toggle(code, { label: s.label, price: s.price })}>{s.number}</button>
                );
              })}
            </div>
          ))}
          <p className="hint">Dark seats are taken. Point at a seat to see its price.</p>
        </div>
        <Summary eventId={id} basket={basket} onRemove={(s) => toggle(code, s)} onTaken={map.reload} />
      </div>
    </div>
  );
}
