import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { rupees, type EventSummary, type SectionSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";
import StadiumPicker from "../components/StadiumPicker.tsx";

export default function Event() {
  const { id } = useParams();
  const event = useApi<{ event: EventSummary }>(`/events/${id}`);
  const sections = useApi<{ sections: SectionSummary[] }>(`/events/${id}/sections`).data?.sections;
  const [group, setGroup] = useState("");
  const e = event.data?.event;
  if (event.error) return <div className="section shell"><p className="error">{event.error}</p></div>;
  if (!e) return <div className="section shell"><p>Loading…</p></div>;
  const groups = [...new Set(sections?.map((s) => s.group))];
  const current = group || groups[0];

  return (
    <>
      <div className="eventhead">
        <div className="shell eventhead-row">
          <div>
            <p className="eventhead-comp">{e.competition}{e.subtitle ? ` · ${e.subtitle}` : ""}</p>
            <h1>{e.title}</h1>
            <p>{e.when} · {e.venue}, {e.city} · {e.entrance}</p>
          </div>
          {e.onSale && <Link className="btn btn-gold" to={`/events/${e.id}/3d`}>Choose seats in 3D</Link>}
        </div>
      </div>
      <div className="section shell">
        {!e.onSale ? <p className="error">Tickets for this event are not on sale.</p> : (
          <>
            <Steps at={1} />
            {e.category === "football" && <StadiumPicker picked={current} onPick={setGroup} />}
            <p className="chips" style={{ marginTop: 16 }}>
              {groups.map((g) => <button key={g} className={"chip" + (g === current ? " on" : "")} onClick={() => setGroup(g)}>{g}</button>)}
            </p>
            <div className="blocks">
              {sections?.filter((s) => s.group === current).map((s) => (
                <Link key={s.code} to={`/events/${e.id}/seats/${encodeURIComponent(s.code)}`}>
                  <b>Block {s.code}</b><br />
                  {rupees(s.minPrice)}{s.maxPrice > s.minPrice ? ` – ${rupees(s.maxPrice)}` : ""}<br />
                  <span className="hint">about {s.free} free</span>
                </Link>
              )) || <p>Loading sections…</p>}
            </div>
          </>
        )}
      </div>
    </>
  );
}
