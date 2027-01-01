import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { rupees, type Order, type User } from "@vistara/shared";
import { api, useApi } from "../api.ts";
import Field from "../components/Field.tsx";
import PasswordField from "../components/PasswordField.tsx";
import { EmptyState, ErrorState, Skeleton } from "../components/States.tsx";

type Mode = "login" | "register" | "forgot-password";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;
const NAME_RE = /^[A-Za-z][A-Za-z .'\-]*$/;
const RULES = "At least 8 characters, with at least one letter and one number.";
const TITLES: Record<Mode, string> = { login: "Log in with a password", register: "Create an account", "forgot-password": "Reset your password" };
const BUTTONS: Record<Mode, string> = { login: "Log in", register: "Create account", "forgot-password": "Email me a link" };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function check(name: string, v: Record<string, string>, mode: Mode): string {
  const x = (v[name] || "").trim();
  if (name === "email") return !x ? "Enter your email." : !EMAIL_RE.test(x) ? "Enter an email like name@example.com." : "";
  if (name === "firstName" || name === "lastName") return !x ? `Enter your ${name === "firstName" ? "first" : "last"} name.` : !NAME_RE.test(x) ? "Use letters only." : "";
  if (name === "password") {
    const p = v.password || "";
    if (!p) return "Enter your password.";
    if (mode === "register" && (p.length < 8 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p))) return RULES;
  }
  return "";
}

export default function Account({ passwords = false }: { passwords?: boolean }) {
  const [params, setParams] = useSearchParams();
  const me = useApi<{ user: User | null }>("/auth/me");
  const user = me.data?.user;
  const orders = useApi<{ orders: Order[] }>(user ? "/orders/mine" : null);
  const [mode, setMode] = useState<Mode>(params.get("mode") === "forgot" ? "forgot-password" : "login");
  const [message, setMessage] = useState<{ text: string; ok?: boolean; link?: string }>({ text: "" });
  const [vals, setVals] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const verify = params.get("verify");
  useEffect(() => {
    if (!verify) return;
    api("/auth/verify-email", "POST", { token: verify }).then(
      () => { setMessage({ text: "Email confirmed.", ok: true }); setParams({}); me.reload(); },
      (e) => setMessage({ text: e.message }),
    );
  }, [verify]);

  const fields = mode === "register" ? ["firstName", "lastName", "email", "password"] : mode === "login" ? ["email", "password"] : ["email"];
  const change = (name: string, v: string) => {
    const next = { ...vals, [name]: v };
    setVals(next);
    if (errors[name]) setErrors({ ...errors, [name]: check(name, next, mode) });
  };
  const blur = (name: string) => setErrors((e) => ({ ...e, [name]: check(name, vals, mode) }));
  const switchMode = (m: Mode) => { setMode(m); setErrors({}); setMessage({ text: "" }); };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    for (const f of fields) { const m = check(f, vals, mode); if (m) found[f] = m; }
    setErrors(found);
    const first = fields.find((f) => found[f]);
    if (first) return void document.getElementById(first)?.focus();
    setBusy(true);
    setMessage({ text: "" });
    try {
      const body = Object.fromEntries(fields.map((f) => [f, f === "password" ? vals[f] || "" : (vals[f] || "").trim()]));
      const d = await api(`/auth/${mode}`, "POST", body);
      // without an email service, the server hands the link back while developing
      setMessage({ text: d.message || "", ok: true, link: d.devVerifyLink || d.devResetLink });
      me.reload();
    } catch (x) {
      setMessage({ text: (x as Error).message });
    }
    setBusy(false);
  };
  const logout = async () => {
    setLoggingOut(true);
    try {
      await api("/auth/logout", "POST");
      me.reload();
    } catch (x) {
      setMessage({ text: (x as Error).message });
    }
    setLoggingOut(false);
  };
  const note = (
    <>
      {message.text && <div className={"note " + (message.ok ? "success" : "error")} role={message.ok ? "status" : "alert"}>{message.text}</div>}
      {message.link && <p><a href={message.link}>Open the email link (shown in development only)</a></p>}
    </>
  );

  if (me.error && !me.data) return <div className="section shell"><ErrorState title="We could not check your login" onRetry={me.reload}>{me.error}</ErrorState></div>;
  if (!me.data) return <div className="section shell"><Skeleton lines={4} height={56} label="Loading your account" /></div>;
  if (!user && !passwords && !verify && !message.text) return <Navigate to="/login" replace />;

  if (!user) {
    return (
      <div className="section shell narrow">
        <div className="section-head"><h1>{TITLES[mode]}</h1><p>Prefer a code by email, Google or Apple? <Link to="/login">Log in another way</Link>.</p></div>
        {note}
        <form className="panel" onSubmit={submit} key={mode} noValidate>
          {mode === "register" && (
            <>
              <Field id="firstName" label="First name" autoComplete="given-name" value={vals.firstName || ""} error={errors.firstName} onChange={(e) => change("firstName", e.target.value)} onBlur={() => blur("firstName")} />
              <Field id="lastName" label="Last name" autoComplete="family-name" value={vals.lastName || ""} error={errors.lastName} onChange={(e) => change("lastName", e.target.value)} onBlur={() => blur("lastName")} />
            </>
          )}
          <Field id="email" label="Email" type="email" inputMode="email" autoComplete="email" value={vals.email || ""} error={errors.email} onChange={(e) => change("email", e.target.value)} onBlur={() => blur("email")} />
          {mode !== "forgot-password" && (
            <PasswordField id="password" label="Password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={vals.password || ""} error={errors.password}
              help={mode === "register" ? RULES : undefined} onChange={(v) => change("password", v)} onBlur={() => blur("password")} />
          )}
          <button className="btn btn-gold" disabled={busy}>{busy ? <><span className="spin" aria-hidden="true" />Please wait…</> : BUTTONS[mode]}</button>
        </form>
        <div className="chips" role="group" aria-label="Other options">
          {(["login", "register", "forgot-password"] as const).filter((m) => m !== mode).map((m) => (
            <button type="button" key={m} className="chip" onClick={() => switchMode(m)}>
              {m === "login" ? "I have an account: log in" : m === "register" ? "Create an account" : "Forgot password"}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (passwords) return <Navigate to="/account" replace />;

  const list = orders.data?.orders;
  return (
    <div className="section shell">
      <div className="section-head acct-head">
        <div>
          <h1>My bookings</h1>
          <p>{[user.firstName, user.email || user.phone].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="acct-actions">
          {user.role === "admin" && <Link className="btn btn-dark" to="/admin">Organiser dashboard</Link>}
          <button type="button" className="btn btn-light" onClick={logout} disabled={loggingOut}>{loggingOut ? "Logging out…" : "Log out"}</button>
        </div>
      </div>
      {note}
      {user.email && !user.emailVerified && <p className="note">Confirm your email to see orders you made as a guest.</p>}
      {!list && !orders.error && (
        <div aria-busy="true">
          <span className="sr-only" role="status">Loading your bookings…</span>
          {[0, 1].map((i) => <div className="panel" key={i}><span className="skel" style={{ height: 22, width: "60%", marginBottom: 12 }} /><span className="skel" style={{ height: 16, marginBottom: 8 }} /><span className="skel" style={{ height: 44, width: 140 }} /></div>)}
        </div>
      )}
      {orders.error && <ErrorState title="We could not load your bookings" onRetry={orders.reload}>{orders.error}</ErrorState>}
      {list?.length === 0 && <EmptyState title="No bookings yet" action={<Link className="btn btn-gold" to="/events">See events</Link>}>When you book seats, your tickets will appear here.</EmptyState>}
      <div className="bookings">
        {list?.map((o) => (
          <article className="panel booking-card" key={o.orderNo} aria-label={o.event.title}>
            <div>
              <h2>{o.event.title}</h2>
              <p className="when">{o.event.when}</p>
              <p>{o.section.name} · {plural(o.tickets.length, "seat")} · {rupees(o.total)}</p>
              <p className="hint">Order {o.orderNo} · <span className={"chip-status " + (o.status === "paid" ? "ok" : "off")}>{o.status === "paid" ? "Paid" : "Refunded"}</span>{o.event.status === "cancelled" && <> <span className="chip-status off">Event cancelled</span></>}</p>
            </div>
            <Link className="btn btn-dark" to={`/order/${o.orderNo}`}>Show tickets<span className="sr-only"> for {o.event.title}</span></Link>
          </article>
        ))}
      </div>
    </div>
  );
}
