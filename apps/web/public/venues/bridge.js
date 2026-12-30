// Connects a 3D venue to VISTARA. Opened as <venue>.html?event=ID it shows the server's taken
// seats and prices, and sends the chosen seat to the page around it. Without ?event it runs alone.
(() => {
  const event = new URLSearchParams(location.search).get("event");
  if (!event) return;
  // the site page provides full screen and the way back, so the venue hides its own
  const css = document.createElement("style");
  css.textContent = "#d-full{display:none!important}";
  document.head.appendChild(css);
  let state = null, S = null, keyOf = null, recount = null;
  const index = new Map();
  const load = fetch(`/api/events/${encodeURIComponent(event)}/venue-state`).then((r) => {
    if (!r.ok) throw new Error("venue state " + r.status);
    return r.json();
  });
  const mark = (section, label, sold) => {
    const i = index.get(section + "|" + label);
    if (i !== undefined) S.sold[i] = sold;
  };
  window.VB = {
    // called by the venue once its seats exist, before the crowd is built
    async apply(seats, key, count) {
      state = await load;
      S = seats; keyOf = key; recount = count;
      const taken = new Set(Object.entries(state.taken).flatMap(([s, l]) => l.map((x) => s + "|" + x)));
      for (let i = 0; i < S.x.length; i++) {
        const k = keyOf(i).join("|");
        index.set(k, i);
        S.sold[i] = taken.has(k) ? 1 : 0;
      }
    },
    price(info) {
      const [section, label] = keyOf(info.i);
      return { ...info, price: state.prices[section]?.[label.split("-")[0]] ?? info.price };
    },
    select(info) {
      const [section, label] = keyOf(info.i);
      parent.postMessage({ type: "vistara:pick", section, label, price: info.price }, location.origin);
    },
  };
  // the page around us passes on seats that were just taken or freed
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.data?.type !== "vistara:seats" || !S) return;
    for (const label of e.data.seats) mark(e.data.section, label, e.data.state === "taken" ? 1 : 0);
    recount?.();
  });
  addEventListener("DOMContentLoaded", () => {
    document.head.insertAdjacentHTML("beforeend", "<style>a.out[href='explore.html']{display:none!important}</style>");
    for (const b of document.querySelectorAll("#book,#book1,#book2")) b.textContent = "Add this seat";
  });
})();
