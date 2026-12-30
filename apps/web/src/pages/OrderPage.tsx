import { Link, useLocation, useParams } from "react-router-dom";
import type { Order } from "@vistara/shared";
import { useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";
import Tickets from "../components/Tickets.tsx";

export default function OrderPage() {
  const { orderNo } = useParams();
  const fromCheckout = useLocation().state as Order | null;
  const fetched = useApi<{ order: Order }>(fromCheckout ? null : `/orders/${orderNo}`);
  const order = fromCheckout || fetched.data?.order;
  return (
    <div className="section shell">
      <Steps at={4} />
      <div className="section-head"><h1>Your tickets</h1></div>
      {order ? <Tickets order={order} /> : <p>{fetched.error ? <>Use <Link to="/find-order">Find my order</Link> with your order number and email.</> : "Loading…"}</p>}
      <Link className="btn btn-dark" to="/events">Book another event</Link>
    </div>
  );
}
