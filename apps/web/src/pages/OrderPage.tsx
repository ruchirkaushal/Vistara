import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { Order } from "@vistara/shared";
import { useApi } from "../api.ts";
import Steps from "../components/Steps.tsx";
import Tickets from "../components/Tickets.tsx";
import OrderLookup from "../components/OrderLookup.tsx";
import { ErrorState, Skeleton } from "../components/States.tsx";

export default function OrderPage() {
  const { orderNo } = useParams();
  const fromCheckout = useLocation().state as Order | null;
  const fetched = useApi<{ order: Order }>(fromCheckout ? null : `/orders/${orderNo}`);
  const [found, setFound] = useState<Order>();
  const order = found || fromCheckout || fetched.data?.order;
  const justBooked = Boolean(fromCheckout);
  const loading = !order && !fetched.error;

  return (
    <div className="section shell">
      <Steps at={4} />
      <div className="section-head">
        <h1>{justBooked ? "You're booked" : order ? "Your tickets" : fetched.error ? "We can't show this order yet" : "Your tickets"}</h1>
        {justBooked && order && <p>Order <b>{order.orderNo}</b> is paid. Keep this page, or your order number and email, to find your tickets again.</p>}
      </div>
      {loading && <div className="co-skel" aria-label="Loading your tickets"><Skeleton lines={4} height={40} label="Loading your tickets" /></div>}
      {order && <Tickets order={order} />}
      {!order && fetched.error && (
        <>
          <ErrorState title="This order is private">
            Orders are only shown to the person who booked them.
            Enter the order number and the email on the order, or <Link to="/login">log in</Link> with the account you booked with.
          </ErrorState>
          <OrderLookup initialOrderNo={orderNo || ""} onFound={setFound} />
        </>
      )}
      <p className="after"><Link className="btn btn-light" to="/events">Book another event</Link></p>
    </div>
  );
}
