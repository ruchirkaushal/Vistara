import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { COUPONS, rupees, seatText, type Hold } from "@vistara/shared";
import { api, useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";

export default function Checkout() {
  const { holdId } = useParams();
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [hold, setHold] = useState<Hold>();
  const [error, setError] = useState("");
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  const me = useApi<{ user: any }>("/auth/me").data;

  useEffect(() => {
    api<{ hold: Hold }>(`/holds/${holdId}?coupon=${encodeURIComponent(applied)}`).then(
      (d) => { setHold(d.hold); setError(""); },
      (e) => { setError(e.message); setApplied(""); },
    );
  }, [holdId, applied]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => setLeft(Math.max(0, Math.round((Date.parse(hold.expiresAt) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [hold]);

  const pay = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { order } = await api("/orders", "POST", { ...Object.fromEntries(f), holdId, coupon: applied, acceptTerms: f.has("terms") });
      go(`/order/${order.orderNo}`, { replace: true, state: order });
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  };
  const release = async () => {
    await api(`/holds/${holdId}`, "DELETE");
    go(`/events/${hold!.event.id}`);
  };

  if (!hold) return <div className="section shell"><p className={error ? "error" : ""}>{error || "Loading…"}</p></div>;
  if (hold.status !== "active") {
    return <div className="section shell"><p className="error">This hold has ended.</p><Link to={`/events/${hold.event.id}`}>Pick seats again</Link></div>;
  }
  const user = me?.user;
  const field = (name: string, label: string, props: object) => (
    <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} required {...props} /></div>
  );

  return (
    <div className="section shell">
      <Steps at={3} />
      <div className="section-head">
        <h1>Checkout</h1>
        <p>{left ? <>We are holding your seats for <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b></> : "Time is up, please pick again"}</p>
      </div>
      <div className="booking">
        <form onSubmit={pay} key={user?.id || "guest"}>
          <div className="panel">
            <h2>Who are the tickets for?</h2>
            {field("firstName", "First name", { maxLength: 40, pattern: "[A-Za-z][A-Za-z .'\\-]*", title: "Letters only", defaultValue: user?.firstName })}
            {field("lastName", "Last name", { maxLength: 40, pattern: "[A-Za-z][A-Za-z .'\\-]*", title: "Letters only", defaultValue: user?.lastName })}
            {field("email", "Email", { type: "email", defaultValue: user?.email })}
            {field("phone", "Mobile", { type: "tel", inputMode: "numeric", maxLength: 10, pattern: "[0-9]{10}", title: "10-digit mobile number", defaultValue: user?.phone || "" })}
            <div className="field"><label htmlFor="country">Country</label>
              <select id="country" name="country"><option>India</option><option>United States</option><option>United Kingdom</option><option>Germany</option></select>
            </div>
          </div>
          <div className="panel">
            <h2>Payment</h2>
            <p className="hint">Demo payment: nothing is charged. Test card 4242 4242 4242 4242.</p>
            {field("card", "Card number", { inputMode: "numeric", maxLength: 19, pattern: "[0-9]{4} ?[0-9]{4} ?[0-9]{4} ?[0-9]{4}", title: "16-digit card number", placeholder: "0000 0000 0000 0000" })}
            {field("exp", "Expires", { maxLength: 7, pattern: "(0[1-9]|1[0-2]) ?/ ?[0-9]{2}", title: "MM/YY", placeholder: "MM / YY" })}
            {field("cvc", "Security code", { type: "password", inputMode: "numeric", maxLength: 3, pattern: "[0-9]{3}", title: "3 digits" })}
            <p><input type="checkbox" id="terms" name="terms" required /> <label htmlFor="terms">I accept the ticket terms and the ground regulations</label></p>
            <button className="btn btn-gold" disabled={busy || !left}>{busy ? "Paying…" : `Pay ${rupees(hold.total)}`}</button>
            {error && <p className="error">{error}</p>}
          </div>
        </form>
        <div className="panel">
          <h2>Your order</h2>
          <p className="hint">{hold.event.title}<br />{hold.event.when}<br />{hold.section.name}</p>
          {hold.seats.map((s) => <div className="line" key={s.label}><span>{seatText(s.label)}</span><b>{rupees(s.price)}</b></div>)}
          <div className="line"><span>Booking fee</span><b>{rupees(hold.bookingFee)}</b></div>
          {hold.discount > 0 && <div className="line"><span>Coupon {hold.coupon}</span><b>−{rupees(hold.discount)}</b></div>}
          <div className="line total"><span>Total</span><b>{rupees(hold.total)}</b></div>
          <div className="field"><label htmlFor="coupon">Coupon</label><input id="coupon" value={coupon} onChange={(e) => setCoupon(e.target.value)} /></div>
          <button type="button" className="btn btn-light btn-small" onClick={() => setApplied(coupon.trim())}>Apply</button>
          {Object.entries(COUPONS).map(([code, c]) => <p className="hint" key={code}><b>{code}</b>: {c.text}</p>)}
          <button type="button" className="btn btn-light btn-small" onClick={release}>Release seats</button>
        </div>
      </div>
    </div>
  );
}
