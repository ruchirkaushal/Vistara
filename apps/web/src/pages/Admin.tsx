import { useState, type FormEvent } from "react";
import { rupees, type Order } from "@vistara/shared";
import { api, useApi } from "../api.ts";

type Stats = { orders: number; revenue: number; events: { id: string; title: string; status: string; sold: number; revenue: number }[] };

export default function Admin() {
  const stats = useApi<Stats>("/admin/stats");
  const orders = useApi<{ orders: Order[] }>("/admin/orders");
  const [message, setMessage] = useState("");
  const run = async (action: () => Promise<string>) => {
    try {
      setMessage(await action());
      stats.reload();
      orders.reload();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const checkIn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    run(async () => {
      const d = await api("/admin/check-in", "POST", Object.fromEntries(new FormData(form)));
      form.reset();
      return `Let in: seat ${d.seat}, ${d.event}`;
    });
  };
  if (stats.error) return <div className="section shell"><p className="error">{stats.error}</p></div>;
  if (!stats.data) return <div className="section shell"><p>Loading…</p></div>;

  return (
    <div className="section shell">
      <div className="section-head"><h1>Organiser dashboard</h1><p>{stats.data.orders} paid orders · {rupees(stats.data.revenue)}</p></div>
      {message && <p className="error">{message}</p>}
      <form className="panel" onSubmit={checkIn}>
        <div className="field"><label htmlFor="code">Gate check-in: ticket code</label><input id="code" name="code" required /></div>
        <button className="btn btn-gold">Check in</button>
      </form>
      <div className="panel scroll">
        <table className="table">
          <thead><tr><th>Event</th><th>Seats sold here</th><th>Takings</th><th /></tr></thead>
          <tbody>{stats.data.events.map((e) => (
            <tr key={e.id}><td>{e.title}</td><td>{e.sold}</td><td>{rupees(e.revenue)}</td><td>
              {e.status === "on_sale" ? <button className="btn btn-light btn-small" onClick={() => confirm(`Cancel ${e.title} and refund every order?`) && run(async () => `Cancelled, ${(await api(`/admin/events/${e.id}/cancel`, "POST")).refunded} orders refunded`)}>Cancel</button> : e.status}
            </td></tr>
          ))}</tbody>
        </table>
      </div>
      <div className="panel scroll">
        <table className="table">
          <thead><tr><th>Order</th><th>Buyer</th><th>Total</th><th /></tr></thead>
          <tbody>{orders.data?.orders.map((o) => (
            <tr key={o.orderNo}><td>{o.orderNo}</td><td>{o.email}</td><td>{rupees(o.total)}</td><td>
              {o.status === "paid" ? <button className="btn btn-light btn-small" onClick={() => confirm(`Refund ${o.orderNo}?`) && run(async () => { await api(`/admin/orders/${o.orderNo}/refund`, "POST"); return "Refunded"; })}>Refund</button> : "Refunded"}
            </td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
