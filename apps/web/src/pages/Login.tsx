import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.ts";
import { firebaseOn, popupToken, smsCode } from "../firebase.ts";
import Field from "../components/Field.tsx";

type Method = "email" | "phone";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

const GoogleMark = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);
const AppleMark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path fill="currentColor" d="M16.4 12.7c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.5 1.3 0 1.8-.8 3.3-.8s2 .8 3.3.8c1.4 0 2.300-1.200 3.100-2.400 1-1.400 1.400-2.800 1.400-2.900 0 0-2.700-1-2.800-4.100zM13.900 5.200c.7-.9 1.200-2.100 1-3.300-1 0-2.300.7-3 1.600-.7.800-1.300 2-1.100 3.200 1.200.1 2.400-.6 3.100-1.500z" />
  </svg>
);

export default function Login() {
  const [method, setMethod] = useState<Method>("email");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [valueErr, setValueErr] = useState("");
  const [codeErr, setCodeErr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const confirmSms = useRef<((code: string) => Promise<string>) | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const codeBox = useRef<HTMLInputElement>(null);
  const go = useNavigate();
  const sms = method === "phone" && firebaseOn;

  // resend countdown: the API allows a new code every 30 seconds
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => { if (sent) codeBox.current?.focus(); }, [sent]);

  const checkValue = (v: string) =>
    method === "email" ? (!v.trim() ? "Enter your email." : !EMAIL_RE.test(v.trim()) ? "Enter an email like name@example.com." : "")
      : (!v ? "Enter your mobile number." : !/^[0-9]{10}$/.test(v) ? "Enter a 10-digit mobile number." : "");

  const run = async (action: () => Promise<void>, onError?: (m: string) => void) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e: any) {
      if (e?.code !== "auth/popup-closed-by-user") {
        const m = String(e?.code || "").startsWith("auth/") ? "That login did not work. Please try again." : e.message;
        (onError || setError)(m);
      }
    }
    setBusy(false);
  };
  const finish = async (idToken: string) => {
    await api("/auth/firebase", "POST", { idToken });
    go("/account");
  };
  const sendCode = () => {
    const m = checkValue(value);
    setValueErr(m);
    if (m) return void document.getElementById("who")?.focus();
    return run(async () => {
      setCodeErr("");
      try {
        if (sms) confirmSms.current = await smsCode(value, holder.current!);
        else setDevCode((await api("/auth/otp/send", "POST", { [method]: value.trim() })).devCode || "");
      } catch (e: any) {
        if (e?.code === "too_soon") setWait(30);
        throw e;
      }
      setCode("");
      setSent(true);
      setWait(30);
    }, (msg) => (sent ? setError(msg) : setValueErr(msg)));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!sent) return void sendCode();
    if (!/^[0-9]{6}$/.test(code)) { setCodeErr("Enter the 6-digit code."); return void codeBox.current?.focus(); }
    run(async () => {
      if (sms) return finish(await confirmSms.current!(code));
      await api("/auth/otp/verify", "POST", { [method]: value.trim(), code });
      go("/account");
    }, (m) => { setCodeErr(m); codeBox.current?.focus(); });
  };
  const change = (next: Method) => {
    setMethod(next);
    setValue("");
    setSent(false);
    setError("");
    setValueErr("");
    setCodeErr("");
    setWait(0);
  };
  const social = (p: "google" | "apple", mark: ReactNode) => (
    <button key={p} type="button" className="btn btn-light wide-btn social" aria-disabled={!firebaseOn || busy} aria-describedby={firebaseOn ? undefined : "social-why"}
      onClick={() => { if (firebaseOn && !busy) run(async () => finish(await popupToken(p))); }}>
      {mark}Continue with {p === "google" ? "Google" : "Apple"}
    </button>
  );

  return (
    <div className="section shell login">
      <div className="panel">
        <h1>Log in or sign up</h1>
        <p className="hint">See your bookings and check out faster. You can also book without an account.</p>

        {social("google", <GoogleMark />)}
        {social("apple", <AppleMark />)}
        {!firebaseOn && <p className="hint" id="social-why">Google and Apple sign-in are not switched on for this site yet. Use an email code below.</p>}
        {error && <div className="note error" role="alert">{error}</div>}

        <p className="or"><span>or use a code</span></p>
        <div className="chips" role="group" aria-label="Where should we send the code?">
          <button type="button" className={"chip" + (method === "email" ? " on" : "")} aria-pressed={method === "email"} onClick={() => change("email")}>Email</button>
          <button type="button" className={"chip" + (method === "phone" ? " on" : "")} aria-pressed={method === "phone"} onClick={() => change("phone")}>Phone number</button>
        </div>

        <form onSubmit={submit} noValidate>
          {!sent ? (
            method === "email"
              ? <Field id="who" key="email" label="Email" type="email" inputMode="email" autoComplete="email" value={value} error={valueErr}
                  onChange={(e) => { setValue(e.target.value); if (valueErr) setValueErr(""); }} onBlur={() => value && setValueErr(checkValue(value))} />
              : <Field id="who" key="phone" label="Mobile number (+91)" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={value} error={valueErr} help="10 digits, without +91"
                  onChange={(e) => { setValue(e.target.value.replace(/\D/g, "")); if (valueErr) setValueErr(""); }} onBlur={() => value && setValueErr(checkValue(value))} />
          ) : (
            <>
              <p>We sent a 6-digit code to <b>{value}</b>. It works for 5 minutes.</p>
              {devCode && <p className="dev-code">Test mode, nothing was sent. Your code is <b>{devCode}</b></p>}
              <Field id="code" ref={codeBox} className="otp-field" inputClassName="otp" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} error={codeErr} help="Enter the 6 digits"
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); if (codeErr) setCodeErr(""); }} />
            </>
          )}
          <button className="btn btn-gold wide-btn" disabled={busy}>{busy ? <><span className="spin" aria-hidden="true" />Please wait…</> : sent ? "Verify and log in" : "Send code"}</button>
          {sent && (
            <div className="code-actions">
              <button type="button" className="btn btn-light" disabled={busy || wait > 0} onClick={sendCode}>{wait > 0 ? `Send again in ${wait}s` : "Send a new code"}</button>
              <button type="button" className="linklike" onClick={() => change(method)}>Use a different {method === "email" ? "email" : "number"}</button>
            </div>
          )}
        </form>
        <div ref={holder} />
        <p className="hint"><Link to="/account/password">Use a password instead</Link></p>
      </div>
    </div>
  );
}
