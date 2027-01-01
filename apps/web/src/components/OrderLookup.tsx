import { useState, type FormEvent } from "react";
import type { Order } from "@vistara/shared";
import { api, ApiError } from "../api.ts";
import Field from "./Field.tsx";

const ORDER_RE = /^vst-[0-9]{4}-[0-9]{3}$/i;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

// "Order number + email" form. Used by Find my order and by the order page when a guest arrives without a login.
export default function OrderLookup({ initialOrderNo = "", onFound, label = "Show my order" }: { initialOrderNo?: string; onFound: (o: Order) => void; label?: string }) {
  const [orderNo, setOrderNo] = useState(initialOrderNo);
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ orderNo?: string; email?: string }>({});
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);

  const check = (which: "orderNo" | "email", v: string) =>
    which === "orderNo"
      ? (!v.trim() ? "Enter the order number from your confirmation." : !ORDER_RE.test(v.trim()) ? "Order numbers look like VST-1234-567." : "")
      : (!v.trim() ? "Enter the email you booked with." : !EMAIL_RE.test(v.trim()) ? "Enter an email like name@example.com." : "");
  const blur = (which: "orderNo" | "email", v: string) => setErrors((e) => ({ ...e, [which]: check(which, v) }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = { orderNo: check("orderNo", orderNo), email: check("email", email) };
    setErrors(next);
    setFailed("");
    if (next.orderNo) return void document.getElementById("lookup-orderNo")?.focus();
    if (next.email) return void document.getElementById("lookup-email")?.focus();
    setBusy(true);
    try {
      onFound((await api<{ order: Order }>("/orders/lookup", "POST", { orderNo: orderNo.trim(), email: email.trim() })).order);
    } catch (x) {
      const code = x instanceof ApiError ? x.code : "";
      setFailed(code === "network" ? "We could not reach the server. Check your connection and try again." : (x as Error).message);
    }
    setBusy(false);
  };

  return (
    <form className="panel lookup" onSubmit={submit} noValidate>
      {failed && <div className="note error" role="alert">{failed}</div>}
      <Field id="lookup-orderNo" name="orderNo" label="Order number" value={orderNo} error={errors.orderNo} help="On your confirmation, like VST-1234-567." autoComplete="off" autoCapitalize="characters" maxLength={12} placeholder="VST-0000-000"
        onChange={(e) => { setOrderNo(e.target.value); if (errors.orderNo) setErrors({ ...errors, orderNo: check("orderNo", e.target.value) }); }} onBlur={() => blur("orderNo", orderNo)} />
      <Field id="lookup-email" name="email" label="Email on the order" type="email" value={email} error={errors.email} autoComplete="email" inputMode="email"
        onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors({ ...errors, email: check("email", e.target.value) }); }} onBlur={() => blur("email", email)} />
      <button className="btn btn-gold" disabled={busy}>{busy ? <><span className="spin" aria-hidden="true" />Looking…</> : label}</button>
    </form>
  );
}
