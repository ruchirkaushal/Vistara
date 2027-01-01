import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { rupees, type Order } from "@vistara/shared";
import { api, ApiError, useApi } from "../api.ts";
import Field from "../components/Field.tsx";
import ConfirmDialog from "../components/ConfirmDialog.tsx";
import { EmptyState, ErrorState, Skeleton } from "../components/States.tsx";

type EventRow = { id: string; title: string; status: string; sold: number; revenue: number };
type Stats = { orders: number; revenue: number; events: EventRow[] };
type Ask = { kind: "cancel"; event: EventRow } | { kind: "refund"; order: Order } | null;
type Result = { kind: "ok" | "used" | "refunded" | "unknown" | "error"; text: string; detail?: string };

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const STATUS: Record<string, string> = { on_sale: "On sale", cancelled: "Cancelled", completed: "Completed" };

export default function Admin() {
  const stats = useApi<Stats>("/admin/stats");
  const orders = useApi<{ orders: Order[] }>("/admin/orders");
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [result, setResult] = useState<Result>();
  const [ask, setAsk] = useState<Ask>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState("");
  const [codeErr, setCodeErr] = useState("");
  const codeBox = useRef<HTMLInputElement>(null);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage(undefined);
    try {
      setMessage({ ok: true, text: await action() });
      stats.reload();
      orders.reload();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
    setAsk(null);
  };

  const checkIn = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (!c) { setCodeErr("Type or scan the ticket code."); return void codeBox.current?.focus(); }
    setCodeErr("");
    setChecking(true);
    try {
      const d = await api("/admin/check-in", "POST", { code: c });
      setResult({ kind: "ok", text: "Valid ticket: let them in", detail: `${d.seat} · ${d.event}` });
      stats.reload();
    } catch (x) {
      const m = (x as Error).message;
      const k = x instanceof ApiError ? x.code : "";
      setResult(
        k === "unknown_ticket" ? { kind: "unknown", text: "Ticket not found", detail: "No ticket has this code. Check the code and try again." }
        : k === "ticket_not_valid" ? (/refund/i.test(m) ? { kind: "refunded", text: "Ticket refunded: do not let in", detail: m } : { kind: "used", text: "Already used: do not let in", detail: m })
        : { kind: "error", text: "Could not check this ticket", detail: m },
      );
    }
    setCode("");
    setChecking(false);
    codeBox.current?.focus();
  };

  if (stats.error) {
    return <div className="section shell"><ErrorState title="The dashboard did not load" onRetry={stats.reload}>{stats.error} Only organiser accounts can open this page: <Link to="/login">log in</Link> with one if needed.</ErrorState></div>;
  }
  if (!stats.data) {
    return (
      <div className="section shell">
        <div className="section-head"><h1>Organiser dashboard</h1></div>
        <Skeleton lines={5} height={48} label="Loading the dashboard" />
      </div>
    );
  }
  const list = orders.data?.orders;
  const paidFor = (id: string) => (list || []).filter((o) => o.event.id === id && o.status === "paid").length;
  const capped = (list?.length || 0) >= 100;

  return (
    <div className="section shell admin">
      <div className="section-head"><h1>Organiser dashboard</h1><p>{plural(stats.data.orders, "paid order")} · {rupees(stats.data.revenue)}</p></div>
      {message && <div className={"note " + (message.ok ? "success" : "error")} role={message.ok ? "status" : "alert"}>{message.text}</div>}

      <form className="panel checkin" onSubmit={checkIn} noValidate>
        <h2>Gate check-in</h2>
        <div className="checkin-row">
          <Field id="code" ref={codeBox} label="Ticket code" value={code} error={codeErr} autoComplete="off" autoCapitalize="characters" spellCheck={false}
            onChange={(e) => { setCode(e.target.value); if (codeErr) setCodeErr(""); }} />
          <button className="btn btn-gold" disabled={checking}>{checking ? <><span className="spin" aria-hidden="true" />Checking…</> : "Check in"}</button>
        </div>
        <div aria-live="polite">
          {result && (
            <div className={"checkin-result " + result.kind} role={result.kind === "ok" ? "status" : "alert"}>
              <span className="mark" aria-hidden="true">{result.kind === "ok" ? "✓" : "✕"}</span>
              <div><b>{result.text}</b>{result.detail && <p>{result.detail}</p>}</div>
            </div>
          )}
        </div>
      </form>

      <h2>Events</h2>
      <div className="panel flush">
        <table className="table stack">
          <thead><tr><th>Event</th><th>Status</th><th>Seats sold</th><th>Takings</th><th><span className="sr-only">Action</span></th></tr></thead>
          <tbody>{stats.data.events.map((e) => (
            <tr key={e.id}>
              <td data-label="Event"><b>{e.title}</b></td>
              <td data-label="Status"><span className={"chip-status " + (e.status === "on_sale" ? "ok" : "off")}>{STATUS[e.status] || e.status}</span></td>
              <td data-label="Seats sold">{e.sold}</td>
              <td data-label="Takings">{rupees(e.revenue)}</td>
              <td className="act">{e.status === "on_sale" && <button type="button" className="btn btn-light" onClick={() => setAsk({ kind: "cancel", event: e })}>Cancel event<span className="sr-only">: {e.title}</span></button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>

      <h2>Latest orders</h2>
      {!list && !orders.error && <Skeleton lines={4} height={40} label="Loading orders" />}
      {orders.error && <ErrorState title="Orders did not load" onRetry={orders.reload}>{orders.error}</ErrorState>}
      {list?.length === 0 && <EmptyState title="No orders yet">Paid orders will appear here as people book.</EmptyState>}
      {list && list.length > 0 && (
        <div className="panel flush">
          <table className="table stack">
            <thead><tr><th>Order</th><th>Buyer</th><th>Total</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead>
            <tbody>{list.map((o) => (
              <tr key={o.orderNo}>
                <td data-label="Order"><b>{o.orderNo}</b></td>
                <td data-label="Buyer" className="wrapany">{o.email}</td>
                <td data-label="Total">{rupees(o.total)}</td>
                <td data-label="Status"><span className={"chip-status " + (o.status === "paid" ? "ok" : "off")}>{o.status === "paid" ? "Paid" : "Refunded"}</span></td>
                <td className="act">{o.status === "paid" && <button type="button" className="btn btn-light" onClick={() => setAsk({ kind: "refund", order: o })}>Refund<span className="sr-only"> {o.orderNo}</span></button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={ask?.kind === "cancel"} danger busy={busy} title={ask?.kind === "cancel" ? `Cancel ${ask.event.title}?` : ""}
        confirmLabel="Cancel event and refund" cancelLabel="Keep the event"
        onCancel={() => setAsk(null)}
        onConfirm={() => ask?.kind === "cancel" && run(async () => `${ask.event.title} was cancelled. ${plural((await api(`/admin/events/${ask.event.id}/cancel`, "POST")).refunded, "order")} refunded.`)}>
        {ask?.kind === "cancel" && <p>{capped ? "At least " : ""}{plural(paidFor(ask.event.id), "buyer")} will be refunded and their seats released. The event stops selling. This cannot be undone.</p>}
      </ConfirmDialog>
      <ConfirmDialog
        open={ask?.kind === "refund"} danger busy={busy} title={ask?.kind === "refund" ? `Refund ${ask.order.orderNo}?` : ""}
        confirmLabel={ask?.kind === "refund" ? `Refund ${rupees(ask.order.total)}` : "Refund"} cancelLabel="Keep the order"
        onCancel={() => setAsk(null)}
        onConfirm={() => ask?.kind === "refund" && run(async () => { await api(`/admin/orders/${ask.order.orderNo}/refund`, "POST"); return `${ask.order.orderNo} was refunded.`; })}>
        {ask?.kind === "refund" && <p>{rupees(ask.order.total)} goes back to {ask.order.email}. Their {plural(ask.order.tickets.length, "ticket")} stop working and the seats are released. This cannot be undone.</p>}
      </ConfirmDialog>
    </div>
  );
}
