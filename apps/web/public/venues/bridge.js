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
  // --- seats the visitor has picked in the list or the 3D view are drawn green, and the list can move the camera ---
  let H = null, glow = null, beam = null, beamGeo = null, ringGeo = null, armed = false, pending = null;
  const lit = new Map(); // seat index -> glowing copy of the seat
  addEventListener("pointerdown", () => { armed = true; }, true);
  addEventListener("keydown", () => { armed = true; }, true);
  const paint = (i, on) => {
    const c = H.chunks.find((k) => i >= k.start && i < k.start + k.count);
    if (!c || !c.lo.instanceColor) return;
    c.lo.setColorAt(i - c.start, new H.THREE.Color().setRGB(0.08, 0.85, 0.3));
    if (!on) c.lo.setColorAt(i - c.start, new H.THREE.Color().setHex(S.col[i]));
    c.lo.instanceColor.needsUpdate = true;
  };
  const showPicked = (groups) => {
    if (!H || !S) { pending = groups; return; }
    const want = new Set(Object.entries(groups).flatMap(([section, labels]) => labels.map((l) => index.get(section + "|" + l))).filter((i) => i !== undefined));
    for (const [i, m] of lit) if (!want.has(i)) { paint(i, false); H.scene.remove(m); lit.delete(i); }
    for (const i of want) if (!lit.has(i)) {
      paint(i, true);
      const m = new H.THREE.Group();
      const seat = new H.THREE.Mesh(H.seatHi, glow); seat.scale.setScalar(1.1);
      m.add(seat, new H.THREE.Mesh(ringGeo, glow), new H.THREE.Mesh(beamGeo, beam));
      m.position.set(S.x[i], S.y[i], S.z[i]); m.rotation.y = S.yaw[i];
      m.traverse((o) => { o.renderOrder = 8; });
      H.scene.add(m); lit.set(i, m);
    }
  };
  window.VB = {
    // the venue hands over what the bridge needs to recolour seats and fly to one
    bind(h) {
      H = h;
      glow = new h.THREE.MeshBasicMaterial({ color: new h.THREE.Color(0.1, 1.5, 0.45), transparent: true, opacity: 0.8, depthWrite: false });
      // the same tall light beam the venue puts over the chosen seat, in green, plus a ring at the seat
      beam = new h.THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: h.THREE.DoubleSide, blending: h.THREE.AdditiveBlending,
        vertexShader: "varying float y; void main(){ y=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: "varying float y; void main(){ gl_FragColor=vec4(vec3(.3,2.3,.6)*(1.-y)*(1.-y)*.75,1.); }",
      });
      beamGeo = new h.THREE.CylinderGeometry(0.16, 0.16, 16, 12, 1, true).translate(0, 8.8, 0);
      ringGeo = new h.THREE.TorusGeometry(0.62, 0.035, 8, 40).rotateX(Math.PI / 2);
      if (pending) showPicked(pending);
    },
    // called whenever the venue picks a seat of its own accord (a click, arrow keys)
    chosen(i) {
      if (!armed || !keyOf || i < 0) return;
      const [section, label] = keyOf(i);
      parent.postMessage({ type: "vistara:focus", section, label }, location.origin);
    },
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
    if (e.origin !== location.origin) return;
    if (e.data?.type === "vistara:picked") return showPicked(e.data.groups || {});
    if (e.data?.type === "vistara:focus" && H && S) {
      const i = index.get(e.data.section + "|" + e.data.label);
      if (i !== undefined) H.sit(i);
      return;
    }
    if (e.data?.type !== "vistara:seats" || !S) return;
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
