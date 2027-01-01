import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api.ts";
import PasswordField from "../components/PasswordField.tsx";

const RULES = "At least 8 characters, with at least one letter and one number.";

export default function Reset() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");
  const [dead, setDead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const go = useNavigate();
  const bad = (p: string) => (!p ? "Enter a new password." : p.length < 8 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p) ? RULES : "");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const m = bad(password);
    setFieldError(m);
    if (m) return void document.getElementById("password")?.focus();
    setBusy(true);
    setError("");
    try {
      await api("/auth/reset-password", "POST", { token, password });
      setSaved(true);
    } catch (x) {
      if (x instanceof ApiError && x.code === "bad_token") setDead(true);
      else setError(x instanceof ApiError && x.code === "network" ? "We could not reach the server. Please try again." : (x as Error).message);
    }
    setBusy(false);
  };

  if (!token || dead) {
    return (
      <div className="section shell narrow">
        <div className="state" role="alert">
          <h1>This reset link has expired or is not valid</h1>
          <p>Reset links work once, for one hour. Ask for a new link and we will email it to you.</p>
          <Link className="btn btn-gold" to="/account/password?mode=forgot">Ask for a new link</Link>
        </div>
      </div>
    );
  }
  if (saved) {
    return (
      <div className="section shell narrow">
        <div className="state">
          <h1>Password saved</h1>
          <p role="status">Your new password works now, and you are logged in.</p>
          <button type="button" className="btn btn-gold" onClick={() => go("/account")}>See my bookings</button>
        </div>
      </div>
    );
  }
  return (
    <div className="section shell narrow">
      <form className="panel" onSubmit={submit} noValidate>
        <h1>Choose a new password</h1>
        {error && <div className="note error" role="alert">{error}</div>}
        <PasswordField id="password" label="New password" autoComplete="new-password" value={password} error={fieldError} help={RULES}
          onChange={(v) => { setPassword(v); if (fieldError) setFieldError(bad(v)); }} onBlur={() => password && setFieldError(bad(password))} />
        <button className="btn btn-gold" disabled={busy}>{busy ? <><span className="spin" aria-hidden="true" />Saving…</> : "Save password"}</button>
      </form>
    </div>
  );
}
