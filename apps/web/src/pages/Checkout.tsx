import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { COUPONS, rupees, seatText, type Hold } from "@vistara/shared";
import { api, ApiError, useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";
import Field from "../components/Field.tsx";
import PayBar from "../components/PayBar.tsx";
import ConfirmDialog from "../components/ConfirmDialog.tsx";
import { ErrorState, Skeleton } from "../components/States.tsx";

type Values = { fullName: string; email: string; phone: string; country: string; card: string; exp: string; cvc: string; terms: boolean };
type Errors = Partial<Record<keyof Values, string>>;
const ORDER: (keyof Values)[] = ["fullName", "email", "phone", "card", "exp", "cvc", "terms"];
const NAME_RE = /^[A-Za-z][A-Za-z .'\-]*$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// "Asha Kumari Rao" -> first "Asha Kumari", last "Rao". The API needs both.
const splitName = (full: string) => {
  const words = full.trim().split(/\s+/).filter(Boolean);
  return { firstName: words.slice(0, -1).join(" "), lastName: words.length ? words[words.length - 1] : "" };
};

function validate(name: keyof Values, v: Values): string {
  switch (name) {
    case "fullName": {
      const { firstName, lastName } = splitName(v.fullName);
      if (!v.fullName.trim()) return "Enter the name for the tickets.";
      if (!firstName) return "Enter first and last name, like Asha Rao.";
      if (!NAME_RE.test(firstName) || !NAME_RE.test(lastName) || firstName.length > 40 || lastName.length > 40) return "Use letters only (no digits or symbols).";
      return "";
    }
    case "email": return !v.email.trim() ? "Enter your email." : !EMAIL_RE.test(v.email.trim()) ? "Enter an email like name@example.com." : "";
    case "phone": return !v.phone ? "Enter your mobile number." : !/^[0-9]{10}$/.test(v.phone) ? "Enter a 10-digit mobile number." : "";
    case "card": return !v.card ? "Enter the card number." : v.card.replace(/\D/g, "").length !== 16 ? "Enter all 16 digits of the card number." : "";
    case "exp": {
      const m = /^(0[1-9]|1[0-2])\/([0-9]{2})$/.exec(v.exp);
      if (!v.exp) return "Enter the expiry date.";
      if (!m) return "Enter the expiry as MM/YY, like 08/29.";
      return new Date(2000 + Number(m[2]), Number(m[1])) <= new Date() ? "This card has expired." : "";
    }
    case "cvc": return !v.cvc ? "Enter the security code." : !/^[0-9]{3}$/.test(v.cvc) ? "The security code is 3 digits." : "";
    case "terms": return v.terms ? "" : "Tick the box to accept the terms.";
    default: return "";
  }
}

function useWide() {
  const q = "(min-width: 801px)";
  const [wide, setWide] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

export default function Checkout() {
  const { holdId } = useParams();
  const go = useNavigate();
  const wide = useWide();
  const me = useApi<{ user: any }>("/auth/me").data;
  const user = me?.user;
  const formRef = useRef<HTMLFormElement>(null);

  const [hold, setHold] = useState<Hold>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState("");
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string }>();
  const [left, setLeft] = useState<number>();
  const [announce, setAnnounce] = useState("");
  const [values, setValues] = useState<Values>({ fullName: "", email: "", phone: "", country: "India", card: "", exp: "", cvc: "", terms: false });
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [askRelease, setAskRelease] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [openSummary, setOpenSummary] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const lastLeft = useRef<number | undefined>(undefined);

  useEffect(() => {
    api<{ hold: Hold }>(`/holds/${holdId}?coupon=${encodeURIComponent(applied)}`).then(
      (d) => {
        setHold(d.hold); setLoadError("");
        if (applied) setCouponMsg({ ok: true, text: `Coupon ${applied.toUpperCase()} applied.` });
      },
      (e) => {
        if (hold) { setCouponMsg({ ok: false, text: e.message }); setApplied(""); } else setLoadError(e.message);
      },
    );
  }, [holdId, applied, attempt]);

  // fill from the account once, without overwriting what was typed
  useEffect(() => {
    if (!user) return;
    setValues((v) => ({
      ...v,
      fullName: v.fullName || `${user.firstName || ""} ${user.lastName || ""}`.trim(),
      email: v.email || user.email || "",
      phone: v.phone || (user.phone || "").replace(/\D/g, "").slice(-10),
    }));
  }, [user?.id]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const s = Math.max(0, Math.round((Date.parse(hold.expiresAt) - Date.now()) / 1000));
      const prev = lastLeft.current;
      lastLeft.current = s;
      if (prev !== undefined && prev > 120 && s <= 120 && s > 0) setAnnounce("2 minutes left to pay for your seats.");
      if (prev !== undefined && prev > 30 && s <= 30 && s > 0) setAnnounce("30 seconds left to pay for your seats.");
      if (prev !== undefined && prev > 0 && s === 0) setAnnounce("Time is up. Your seats were released.");
      setLeft(s);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [hold?.id, hold?.expiresAt]);

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    const next = { ...values, [k]: v };
    setValues(next);
    if (errors[k] || submitted) setErrors((e) => ({ ...e, [k]: validate(k, next) }));
  };
  const blur = (k: keyof Values) => setErrors((e) => ({ ...e, [k]: validate(k, values) }));

  const pay = async (e: FormEvent) => {
    e.preventDefault();
    if (!hold) return;
    setServerError("");
    setSubmitted(true);
    const found: Errors = {};
    for (const k of ORDER) { const m = validate(k, values); if (m) found[k] = m; }
    setErrors(found);
    const first = ORDER.find((k) => found[k]);
    if (first) return void document.getElementById(first)?.focus();
    setBusy(true);
    try {
      const { firstName, lastName } = splitName(values.fullName);
      const { order } = await api("/orders", "POST", {
        holdId, firstName, lastName, email: values.email.trim(), phone: values.phone, country: values.country,
        card: values.card, exp: values.exp, cvc: values.cvc, acceptTerms: values.terms, coupon: applied,
      });
      go(`/order/${order.orderNo}`, { replace: true, state: order });
    } catch (x) {
      setServerError(x instanceof ApiError && x.code === "network" ? "We could not reach the server. Nothing was charged. Please try again." : (x as Error).message);
      setBusy(false);
      setTimeout(() => alertRef.current?.focus(), 0);
    }
  };

  const release = async () => {
    setReleasing(true);
    try {
      await api(`/holds/${holdId}`, "DELETE");
      go(`/events/${hold!.event.id}/tickets`);
    } catch (x) {
      setAskRelease(false);
      setReleasing(false);
      setServerError((x as Error).message);
    }
  };

  if (!hold) {
    return (
      <div className="section shell">
        <Steps at={3} />
        {loadError
          ? <ErrorState title="We could not open your checkout" onRetry={() => { setLoadError(""); setAttempt((n) => n + 1); }}>{loadError} Your seats may have been released: you can also <Link to="/events">pick seats again</Link>.</ErrorState>
          : <div className="co-skel"><Skeleton lines={2} height={56} label="Loading checkout" /><Skeleton lines={6} height={44} label="Loading form" /></div>}
      </div>
    );
  }

  const n = hold.seats.length;
  const seats = `${n} ${n === 1 ? "seat" : "seats"}`;
  const ended = hold.status !== "active" || left === 0;
  if (ended) {
    return (
      <div className="section shell">
        <Steps at={3} />
        <div className="state timeup" role="alert">
          <h1>{hold.status === "converted" ? "These seats are already booked" : hold.status === "released" ? "These seats were released" : "Time is up"}</h1>
          <p>{hold.status === "converted" ? "This checkout was completed. Use Find my order to see the tickets." : "We let the seats go so other people can book them. Nothing was charged. Choose your seats again to start over."}</p>
          <Link className="btn btn-gold" to={`/events/${hold.event.id}/tickets`}>Back to {hold.event.title}</Link>
        </div>
      </div>
    );
  }

  const summaryBody = (
    <>
      <p className="hint">{hold.event.title}<br />{hold.event.when}<br />{hold.section.name}</p>
      {hold.seats.map((s) => <div className="line" key={s.label}><span>{seatText(s.label)}</span><b>{rupees(s.price)}</b></div>)}
      <div className="line"><span>Booking fee</span><b>{rupees(hold.bookingFee)}</b></div>
      {hold.discount > 0 && <div className="line"><span>Coupon {hold.coupon}</span><b>−{rupees(hold.discount)}</b></div>}
      <div className="line total"><span>Total</span><b>{rupees(hold.total)}</b></div>
      <details className="coupon">
        <summary>Have a coupon?</summary>
        <form onSubmit={(e) => { e.preventDefault(); setCouponMsg(undefined); setApplied(coupon.trim()); }}>
          <div className="coupon-row">
            <Field id="coupon" label="Coupon code" value={coupon} autoComplete="off" autoCapitalize="characters" onChange={(e) => setCoupon(e.target.value)} />
            <button className="btn btn-dark" disabled={!coupon.trim()}>Apply</button>
          </div>
          {couponMsg && <p className={"note " + (couponMsg.ok ? "success" : "error")} role={couponMsg.ok ? "status" : "alert"}>{couponMsg.text}</p>}
          {Object.entries(COUPONS).map(([code, c]) => <p className="hint" key={code}><b>{code}</b>: {c.text}</p>)}
        </form>
      </details>
    </>
  );

  const summary = wide
    ? <aside className="panel co-summary" aria-label="Your order"><h2>Your order</h2>{summaryBody}</aside>
    : (
      <details className="panel co-summary" open={openSummary} onToggle={(e) => setOpenSummary(e.currentTarget.open)}>
        <summary><span>Order summary · {seats}</span><b>{rupees(hold.total)}</b></summary>
        {summaryBody}
      </details>
    );

  const list = ORDER.filter((k) => errors[k]);

  return (
    <div className="section shell has-paybar">
      <Steps at={3} />
      <div className="co-top">
        <div>
          <h1>Seats held for <span className="co-timer">{mmss(left ?? 0)}</span></h1>
          <p>{hold.event.title} · {hold.event.when} · {seats}</p>
        </div>
        <button type="button" className="btn btn-light" onClick={() => setAskRelease(true)}>Release seats</button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      <div className="co-grid">
        <form ref={formRef} className="co-form" onSubmit={pay} noValidate>
          {(list.length > 0 && submitted || serverError) && (
            <div className="note error co-alert" role="alert" tabIndex={-1} ref={alertRef}>
              {serverError
                ? <span>{serverError}</span>
                : <div><b>Please fix {list.length} {list.length === 1 ? "thing" : "things"} before paying:</b>
                    <ul>{list.map((k) => <li key={k}><a href={"#" + k} onClick={(e) => { e.preventDefault(); document.getElementById(k)?.focus(); }}>{errors[k]}</a></li>)}</ul></div>}
            </div>
          )}
          <div className="panel">
            <h2>Who are the tickets for?</h2>
            <Field id="fullName" label="Full name" value={values.fullName} error={errors.fullName} autoComplete="name" maxLength={80} onChange={(e) => set("fullName", e.target.value)} onBlur={() => blur("fullName")} />
            <Field id="email" label="Email" type="email" inputMode="email" value={values.email} error={errors.email} autoComplete="email" onChange={(e) => set("email", e.target.value)} onBlur={() => blur("email")} help={errors.email ? undefined : "Your order number and tickets are linked to this email."} />
            <Field id="phone" label="Mobile number" type="tel" inputMode="numeric" value={values.phone} error={errors.phone} autoComplete="tel" maxLength={14}
              onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); set("phone", d.length > 10 ? d.slice(-10) : d); }} onBlur={() => blur("phone")} />
            <Field id="country" label="Country" value={values.country} onChange={(e) => set("country", e.target.value)} autoComplete="country-name"
              select={<>{["India", "United States", "United Kingdom", "Germany"].map((c) => <option key={c}>{c}</option>)}</>} />
          </div>
          <div className="panel">
            <h2>Payment</h2>
            <p className="hint">Demo payment: nothing is charged. Use test card 4242 4242 4242 4242, any future date, any 3 digits.</p>
            <Field id="card" label="Card number" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" maxLength={19} value={values.card} error={errors.card}
              onChange={(e) => set("card", e.target.value.replace(/\D/g, "").slice(0, 16).replace(/(.{4})(?=.)/g, "$1 "))} onBlur={() => blur("card")} />
            <div className="co-pair">
              <Field id="exp" label="Expiry (MM/YY)" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" maxLength={5} value={values.exp} error={errors.exp}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "").slice(0, 4);
                  const typedForward = e.target.value.length > values.exp.length;
                  set("exp", d.length >= 3 ? d.slice(0, 2) + "/" + d.slice(2) : d.length === 2 && typedForward ? d + "/" : d);
                }} onBlur={() => blur("exp")} />
              <Field id="cvc" label="Security code" inputMode="numeric" autoComplete="cc-csc" maxLength={3} value={values.cvc} error={errors.cvc} help="3 digits on the card"
                onChange={(e) => set("cvc", e.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={() => blur("cvc")} />
            </div>
            <div className={"field" + (errors.terms ? " invalid" : "")}>
              <div className="check">
                <input type="checkbox" id="terms" name="terms" checked={values.terms} aria-invalid={errors.terms ? true : undefined} aria-describedby={errors.terms ? "terms-err" : undefined}
                  onChange={(e) => set("terms", e.target.checked)} onBlur={() => blur("terms")} />
                <label htmlFor="terms">I accept the ticket terms and the ground regulations</label>
              </div>
              {errors.terms && <p className="err" id="terms-err" role="alert">{errors.terms}</p>}
            </div>
            <button className="btn btn-gold pay-desktop" disabled={busy}>{busy ? <><span className="spin" aria-hidden="true" />Paying…</> : `Pay ${rupees(hold.total)}`}</button>
          </div>
          <PayBar className="mobile-only" count={n} total={rupees(hold.total)} label={`Pay ${rupees(hold.total)}`} busy={busy}
            onClick={() => formRef.current?.requestSubmit()}>
            <span className="sr-only"> total including booking fee</span>
          </PayBar>
        </form>
        {summary}
      </div>

      <ConfirmDialog open={askRelease} title={`Release ${seats}?`} confirmLabel={`Release ${seats}`} cancelLabel="Keep my seats" danger busy={releasing}
        onConfirm={release} onCancel={() => setAskRelease(false)}>
        <p>Your {seats} will go back on sale straight away and you will return to {hold.event.title}. Nothing has been charged.</p>
      </ConfirmDialog>
    </div>
  );
}
