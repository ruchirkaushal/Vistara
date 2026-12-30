import { useState, type FormEvent } from "react";
import type { Order } from "@vistara/shared";
import { api } from "../api.ts";
import Tickets from "../components/Tickets.tsx";

export default function FindOrder() {
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState("");
  const find = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setOrder(undefined);
    try {
      setOrder((await api("/orders/lookup", "POST", Object.fromEntries(new FormData(e.currentTarget)))).order);
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return (
    <div className="section shell">
      <div className="section-head"><h1>Find my order</h1></div>
      <form className="panel" onSubmit={find}>
        <div className="field"><label htmlFor="orderNo">Order number</label>
          <input id="orderNo" name="orderNo" required maxLength={12} pattern="[Vv][Ss][Tt]-[0-9]{4}-[0-9]{3}" title="Like VST-1234-567" placeholder="VST-0000-000" /></div>
        <div className="field"><label htmlFor="email">Email on the order</label><input id="email" name="email" type="email" required /></div>
        <button className="btn btn-gold">Show my order</button>
        {error && <p className="error">{error}</p>}
      </form>
      {order && <Tickets order={order} />}
    </div>
  );
}
