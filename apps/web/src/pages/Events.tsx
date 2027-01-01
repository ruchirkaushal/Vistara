import { useOutletContext, useSearchParams } from "react-router-dom";
import { CATEGORIES, type EventSummary } from "@vistara/shared";
import { useApi } from "../api.ts";
import EventList, { EventListSkeleton } from "../components/EventList.tsx";
import { EmptyState, ErrorState } from "../components/States.tsx";

const WHEN = [{ id: "", label: "Any date" }, { id: "week", label: "This week" }, { id: "month", label: "This month" }];
const SORT = [{ id: "soon", label: "Soonest" }, { id: "price", label: "Lowest price" }];

export default function Events() {
  const city = useOutletContext<string>();
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "";
  const when = params.get("when") || "";
  const sort = params.get("sort") === "price" ? "price" : "soon";
  const q = params.get("q") || "";
  const { data, error, reload } = useApi<{ events: EventSummary[] }>(`/events?${new URLSearchParams({ category, q, city })}`);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const filtered = category || when || q;

  let events = data?.events;
  if (events) {
    const now = Date.now();
    const limit = when === "week" ? now + 7 * 864e5 : when === "month" ? now + 31 * 864e5 : Infinity;
    events = events.filter((e) => new Date(e.startsAt).getTime() <= limit)
      .sort((a, b) => sort === "price" ? a.fromPrice - b.fromPrice : a.startsAt.localeCompare(b.startsAt));
  }

  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button type="button" key={label} className={"chip" + (on ? " on" : "")} aria-pressed={on} onClick={onClick}>{label}</button>
  );

  return (
    <div className="section shell">
      <h1 className="page-h1">{city && city !== "All cities" ? `Events in ${city}` : "All events"}</h1>
      <div className="filters">
        <div role="group" aria-label="Sport" className="chips">
          {chip(!category, "All sports", () => set("category", ""))}
          {CATEGORIES.filter((c) => !c.soon).map((c) => chip(category === c.id, c.label, () => set("category", c.id)))}
        </div>
        <div role="group" aria-label="Date" className="chips">{WHEN.map((w) => chip(when === w.id, w.label, () => set("when", w.id)))}</div>
        <div role="group" aria-label="Sort by" className="chips seg">{SORT.map((s) => chip(sort === s.id, s.label, () => set("sort", s.id === "soon" ? "" : s.id)))}</div>
      </div>
      <p className="hint count" role="status">{events ? `${events.length} ${events.length === 1 ? "event" : "events"}${q ? ` for “${q}”` : ""}` : "Loading events…"}</p>
      {error ? <ErrorState title="We could not load events" onRetry={reload}>{error}</ErrorState>
        : !data ? <EventListSkeleton count={4} />
        : <EventList events={events} empty={
          <EmptyState title="No events match"
            action={filtered ? <button type="button" className="btn btn-dark" onClick={() => setParams({}, { replace: true })}>Clear filters</button> : undefined}>
            {filtered ? `Nothing in ${city} fits these filters${q ? ` or the search “${q}”` : ""}. Clear them to see every event.` : `There are no events in ${city} right now. Pick another city from the menu at the top.`}
          </EmptyState>} />}
    </div>
  );
}
