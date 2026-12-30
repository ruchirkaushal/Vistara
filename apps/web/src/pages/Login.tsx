import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.ts";
import { firebaseOn, popupToken, smsCode } from "../firebase.ts";

type Method = "email" | "phone";

export default function Login() {
  const [method, setMethod] = useState<Method>("email");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const confirmSms = useRef<((code: string) => Promise<string>) | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const go = useNavigate();
  const sms = method === "phone" && firebaseOn;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e: any) {
      if (e?.code !== "auth/popup-closed-by-user") {
        setError(String(e?.code || "").startsWith("auth/") ? "That login did not work. Please try again." : e.message);
      }
    }
    setBusy(false);
  };
  const finish = async (idToken: string) => {
    await api("/auth/firebase", "POST", { idToken });
    go("/account");
  };
  const sendCode = () => run(async () => {
    if (sms) confirmSms.current = await smsCode(value, holder.current!);
    else setDevCode((await api("/auth/otp/send", "POST", { [method]: value })).devCode || "");
    setCode("");
    setSent(true);
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!sent) return void sendCode();
    run(async () => {
      if (sms) return finish(await confirmSms.current!(code));
      await api("/auth/otp/verify", "POST", { [method]: value, code });
      go("/account");
    });
  };
  const change = (next: Method) => {
    setMethod(next);
    setValue("");
    setSent(false);
    setError("");
  };

  return (
    <div className="section shell login">
      <div className="panel">
        <h2>Log in or sign up</h2>
        <p className="hint">See your bookings and check out faster.</p>

        {(["google", "apple"] as const).map((p) => (
          <button key={p} className="btn btn-light wide-btn" disabled={!firebaseOn || busy} onClick={() => run(async () => finish(await popupToken(p)))}>
            Continue with {p === "google" ? "Google" : "Apple"}
          </button>
        ))}
        {!firebaseOn && <p className="hint">Google and Apple login are not switched on yet.</p>}

        <p className="or"><span>or</span></p>
        <div className="chips">
          <button className={"chip" + (method === "email" ? " on" : "")} onClick={() => change("email")}>Email</button>
          <button className={"chip" + (method === "phone" ? " on" : "")} onClick={() => change("phone")}>Phone number</button>
        </div>

        <form onSubmit={submit}>
          {!sent ? (
            <div className="field">
              <label htmlFor="who">{method === "email" ? "Email" : "Mobile number (+91)"}</label>
              {method === "email"
                ? <input id="who" key="email" type="email" autoComplete="email" required value={value} onChange={(e) => setValue(e.target.value)} />
                : <input id="who" key="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={10} pattern="[0-9]{10}" title="10-digit mobile number" value={value} onChange={(e) => setValue(e.target.value)} />}
            </div>
          ) : (
            <>
              <p>Enter the 6-digit code for <b>{value}</b>.</p>
              {devCode && <p className="dev-code">Test mode, nothing was sent. Your code is <b>{devCode}</b></p>}
              <div className="field">
                <label htmlFor="code">Code</label>
                <input id="code" className="otp" inputMode="numeric" autoComplete="one-time-code" autoFocus required maxLength={6} pattern="[0-9]{6}" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              </div>
            </>
          )}
          <button className="btn btn-gold wide-btn" disabled={busy}>{busy ? "Please wait…" : sent ? "Verify and log in" : "Send code"}</button>
          {sent && (
            <p className="chips">
              <button type="button" className="chip" disabled={busy} onClick={sendCode}>Send again</button>
              <button type="button" className="chip" onClick={() => change(method)}>Change {method === "email" ? "email" : "number"}</button>
            </p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </form>
        <div ref={holder} />
        <p className="hint"><Link to="/account/password">Use a password instead</Link></p>
      </div>
    </div>
  );
}
