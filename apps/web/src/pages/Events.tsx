import { useOutletContext, useSearchParams } from "react-router-dom";
import { CATEGORIES, type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import EventList from "../components/EventList.tsx";

export default function Events() {
  const city = useOutletContext<string>();
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "";
  const query = new URLSearchParams({ category, q: params.get("q") || "", city });
  const { data, error } = useApi<{ events: EventSummary[] }>(`/events?${query}`);
  return (
    <div className="section shell">
      <div className="section-head">
        <h1>Events</h1>
        <div className="chips">
          {[{ id: "", label: "All" }, ...CATEGORIES.filter((c) => !("soon" in c && c.soon))].map((c) => (
            <button key={c.id} className={"chip" + (category === c.id ? " on" : "")} onClick={() => setParams(c.id ? { category: c.id } : {})}>{c.label}</button>
          ))}
        </div>
      </div>
      {error ? <p className="error">{error}</p> : <EventList events={data?.events} />}
    </div>
  );
}
