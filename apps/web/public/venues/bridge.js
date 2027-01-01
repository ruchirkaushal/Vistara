// Connects a 3D venue to VISTARA. Opened as <venue>.html?event=ID it shows the server's taken
// seats and prices, and sends the chosen seat to the page around it. Without ?event it runs alone.
const CHROME_CSS = `
/* VISTARA chrome: 44px targets, visible focus, phone layout, touch hint */
button:focus-visible,input:focus-visible,a:focus-visible,canvas:focus-visible{outline:3px solid #F5B93F!important;outline-offset:2px}
#dock button{min-width:44px;height:44px}
#seatbar button{width:44px;height:44px}
#seatbar #book2{height:44px}
#cMin,#cMax{width:44px!important;height:44px!important}
#mini{min-height:44px}
#res button{min-height:44px}
#q{min-height:44px}
.tabs button,#blocks button{min-height:44px}
.yel,.out{min-height:44px}
#modal input{min-height:44px}
.tag,.plate{color:#fff}
#touchhint{position:fixed;left:50%;top:80px;transform:translateX(-50%);z-index:12;max-width:calc(100vw - 24px);padding:10px 16px;border-radius:999px;background:rgba(6,23,15,.92);border:1px solid rgba(255,255,255,.25);color:#fff;font-size:14px;text-align:center;pointer-events:none;transition:opacity .6s}
#touchhint.off{opacity:0}
@media (min-width:761px){#touchhint{display:none}}
@media (max-width:760px){
  #card{bottom:72px!important;max-height:42dvh!important}
  #card:not(.min){border-radius:16px 16px 12px 12px}
  #dock{bottom:8px!important;padding:4px!important}
  #compass{width:48px!important;height:48px!important;top:80px!important}
  #seatbar{top:80px!important;left:64px!important;transform:none!important}
  .sheet{bottom:72px!important;max-height:calc(100dvh - 160px)!important}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}#touchhint{transition:none}}
`;
(() => {
  const event = new URLSearchParams(location.search).get("event");
  if (!event) return;
  // the site page provides full screen and the way back, so the venue hides its own
  const css = document.createElement("style");
  css.textContent = "#d-full{display:none!important}" + CHROME_CSS;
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
  // tell the page around us when the scene is drawn (or that it cannot be)
  const tell = (type) => parent.postMessage({ type }, location.origin);
  let told = false;
  const poll = setInterval(() => {
    if (window.READY && S && !told) { told = true; clearInterval(poll); tell("vistara:ready"); }
  }, 250);
  load.catch(() => tell("vistara:failed"));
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
    // one-line touch hint that fades after the first touch
    if (matchMedia("(pointer:coarse)").matches || innerWidth <= 760) {
      const h = document.createElement("div");
      h.id = "touchhint"; h.setAttribute("role", "status");
      h.textContent = "Drag to rotate, pinch to zoom, tap a seat";
      document.body.appendChild(h);
      const off = () => { h.classList.add("off"); setTimeout(() => h.remove(), 800); };
      addEventListener("pointerdown", off, { once: true, capture: true });
      setTimeout(off, 12000);
    }
    // Escape closes sheets and the search list
    addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll(".sheet.on").forEach((x) => x.classList.remove("on"));
      document.getElementById("res")?.classList.remove("on");
      const m = document.getElementById("modal"); if (m) m.classList.remove("on");
    });
    const q = document.getElementById("q"); if (q) q.setAttribute("enterkeyhint", "search");
    document.head.insertAdjacentHTML("beforeend", "<style>a.out[href='explore.html']{display:none!important}</style>");
    for (const b of document.querySelectorAll("#book,#book1,#book2")) b.textContent = "Add this seat";
  });
})();
