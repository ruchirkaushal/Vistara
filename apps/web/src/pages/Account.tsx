import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { rupees, type Order, type User } from "@vistara/shared";
import { api, useApi } from "../api.ts";

export default function Account({ passwords = false }: { passwords?: boolean }) {
  const [params, setParams] = useSearchParams();
  const me = useApi<{ user: User | null }>("/auth/me");
  const user = me.data?.user;
  const orders = useApi<{ orders: Order[] }>(user ? "/orders/mine" : null).data?.orders;
  const [mode, setMode] = useState<"login" | "register" | "forgot-password">("login");
  const [message, setMessage] = useState<{ text: string; link?: string }>({ text: "" });

  const verify = params.get("verify");
  useEffect(() => {
    if (!verify) return;
    api("/auth/verify-email", "POST", { token: verify }).then(
      () => { setMessage({ text: "Email confirmed." }); setParams({}); me.reload(); },
      (e) => setMessage({ text: e.message }),
    );
  }, [verify]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const d = await api(`/auth/${mode}`, "POST", Object.fromEntries(new FormData(e.currentTarget)));
      // without an email service, the server hands the link back while developing
      setMessage({ text: d.message || "", link: d.devVerifyLink || d.devResetLink });
      me.reload();
    } catch (x) {
      setMessage({ text: (x as Error).message });
    }
  };
  const logout = async () => {
    await api("/auth/logout", "POST");
    me.reload();
  };
  const note = (
    <>
      {message.text && <p className="error">{message.text}</p>}
      {message.link && <p><a href={message.link}>Open the email link (shown in development only)</a></p>}
    </>
  );
  const input = (name: string, label: string, props: object = {}) => (
    <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} required {...props} /></div>
  );

  if (!me.data) return <div className="section shell"><p>{me.error || "Loading…"}</p></div>;
  if (!user && !passwords && !verify && !message.text) return <Navigate to="/login" replace />;
  if (!user) {
    return (
      <div className="section shell" style={{ maxWidth: 480 }}>
        <div className="section-head"><h1>{mode === "login" ? "Log in" : mode === "register" ? "Create account" : "Reset password"}</h1></div>
        <form className="panel" onSubmit={submit} key={mode}>
          {mode === "register" && <>{input("firstName", "First name")}{input("lastName", "Last name")}</>}
          {input("email", "Email", { type: "email" })}
          {mode !== "forgot-password" && input("password", "Password", { type: "password", minLength: mode === "register" ? 8 : undefined })}
          <button className="btn btn-gold">{mode === "login" ? "Log in" : mode === "register" ? "Create account" : "Email me a link"}</button>
          {note}
        </form>
        <p><Link to="/login">Log in with a code, Google or Apple</Link></p>
        <p className="chips">
          {(["login", "register", "forgot-password"] as const).filter((m) => m !== mode).map((m) => (
            <button key={m} className="chip" onClick={() => { setMode(m); setMessage({ text: "" }); }}>
              {m === "login" ? "Log in" : m === "register" ? "Create account" : "Forgot password"}
            </button>
          ))}
        </p>
      </div>
    );
  }
  if (passwords) return <Navigate to="/account" replace />;
  return (
    <div className="section shell">
      <div className="section-head">
        <h1>My bookings</h1>
        <p>{[user.firstName, user.email || user.phone].filter(Boolean).join(" · ")} <button className="btn btn-light btn-small" onClick={logout}>Log out</button></p>
      </div>
      {note}
      {user.email && !user.emailVerified && <p className="hint">Confirm your email to see orders you made as a guest.</p>}
      {user.role === "admin" && <p><Link className="btn btn-dark btn-small" to="/admin">Organiser dashboard</Link></p>}
      {orders?.length === 0 && <p>No bookings yet. <Link to="/events">Browse events</Link></p>}
      {orders?.map((o) => (
        <div className="panel" key={o.orderNo}>
          <h3>{o.event.title}</h3>
          <p>{o.event.when} · {o.section.name} · {o.tickets.length} seats · {rupees(o.total)} · {o.status}</p>
          <Link to={`/order/${o.orderNo}`}>Show tickets</Link>
        </div>
      ))}
    </div>
  );
}
