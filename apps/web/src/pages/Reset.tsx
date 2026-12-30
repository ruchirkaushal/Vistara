import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.ts";

export default function Reset() {
  const [params] = useSearchParams();
  const [error, setError] = useState("");
  const go = useNavigate();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await api("/auth/reset-password", "POST", { token: params.get("token"), password: new FormData(e.currentTarget).get("password") });
      go("/account");
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return (
    <div className="section shell" style={{ maxWidth: 480 }}>
      <form className="panel" onSubmit={submit}>
        <h2>Choose a new password</h2>
        <div className="field"><input name="password" type="password" minLength={8} required aria-label="New password" /></div>
        <button className="btn btn-gold">Save password</button>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
}
