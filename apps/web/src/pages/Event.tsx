import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { rupees, type EventSummary, type SectionSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";
import StadiumPicker from "../components/StadiumPicker.tsx";
import { EmptyState, ErrorState, Skeleton } from "../components/States.tsx";
import { stillFor } from "../components/venueStill.ts";

export default function Event() {
  const { id } = useParams();
  const event = useApi<{ event: EventSummary }>(`/events/${id}`);
  const secs = useApi<{ sections: SectionSummary[] }>(`/events/${id}/sections`);
  const [group, setGroup] = useState("");
  const [sort, setSort] = useState<"price" | "view">("price");
  const e = event.data?.event;

  if (event.error) return <div className="section shell"><ErrorState title="We could not load this event" onRetry={event.reload}>{event.error}</ErrorState></div>;
  if (!e) return <div className="section shell" aria-busy="true"><Skeleton lines={4} height={28} label="Loading event" /><span className="skel" style={{ height: 260 }} /></div>;

  const sections = secs.data?.sections;
  const groups = [...new Set(sections?.map((s) => s.group))];
  const current = group || groups[0];
  const still = stillFor(e.category);
  const blocks = (sections ?? []).filter((s) => s.group === current)
    .sort((a, b) => sort === "price" ? a.minPrice - b.minPrice || a.code.localeCompare(b.code) : b.maxPrice - a.maxPrice || a.code.localeCompare(b.code));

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
          {e.onSale && <Link className="btn btn-gold" to={`/events/${e.id}/3d`}>Choose seats in 3D</Link>}
        </div>
      </div>
      <div className="section shell">
        {!e.onSale ? <EmptyState title="Tickets are not on sale" action={<Link className="btn btn-dark" to="/events">See other events</Link>}>This event is {e.status === "cancelled" ? "cancelled" : "no longer on sale"}.</EmptyState> : (
          <>
            <Steps at={1} />
            <h2 className="pick-h">Choose a block</h2>
            {e.category === "football"
              ? <StadiumPicker picked={current ?? ""} onPick={setGroup} image={still.src} />
              : <figure className="venue-still"><img src={still.src} alt={still.alt} width="860" height="570" /><figcaption>{e.venue}. Choose an area below, or open the 3D view above.</figcaption></figure>}
            {secs.error ? <ErrorState title="We could not load the blocks" onRetry={secs.reload}>{secs.error}</ErrorState>
              : !sections ? <div className="blocks-skel" aria-busy="true"><span className="sr-only" role="status">Loading blocks…</span>{Array.from({ length: 6 }, (_, i) => <span key={i} className="skel" style={{ height: 84 }} />)}</div>
              : !sections.length ? <EmptyState title="No blocks listed yet">Try the 3D view instead.</EmptyState> : (
                <>
                  <div className="block-tools">
                    <label className="area-pick">Area
                      <select value={current} onChange={(ev) => setGroup(ev.target.value)}>
                        {groups.map((g) => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </label>
                    <div role="group" aria-label="Sort blocks" className="chips seg">
                      <button type="button" className={"chip" + (sort === "price" ? " on" : "")} aria-pressed={sort === "price"} onClick={() => setSort("price")}>Lowest price</button>
                      <button type="button" className={"chip" + (sort === "view" ? " on" : "")} aria-pressed={sort === "view"} onClick={() => setSort("view")}>Best view</button>
                    </div>
                  </div>
                  <p className="hint" role="status">{blocks.length} {blocks.length === 1 ? "block" : "blocks"} in {current}.{sort === "view" ? " Best view lists the highest-priced blocks first, which are usually the closest." : ""}</p>
                  <ul className="blocks">
                    {blocks.map((s) => (
                      <li key={s.code}>
                        <Link to={`/events/${e.id}/seats/${encodeURIComponent(s.code)}`} aria-label={`Block ${s.code}, ${rupees(s.minPrice)}${s.maxPrice > s.minPrice ? ` to ${rupees(s.maxPrice)}` : ""}, ${s.free ? `${s.free} seats free` : "sold out"}`}>
                          <b>Block {s.code}</b>
                          <span className="blk-price">{rupees(s.minPrice)}{s.maxPrice > s.minPrice ? ` – ${rupees(s.maxPrice)}` : ""}</span>
                          <span className="hint">{s.free ? `${s.free} seats free` : "Sold out"}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
          </>
        )}
      </div>
    </>
  );
}
