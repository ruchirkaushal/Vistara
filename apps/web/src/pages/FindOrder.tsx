import { useState } from "react";
import type { Order } from "@vistara/shared";
import Tickets from "../components/Tickets.tsx";
import OrderLookup from "../components/OrderLookup.tsx";

export default function FindOrder() {
  const [order, setOrder] = useState<Order>();
  return (
    <div className="section shell">
      <div className="section-head narrow">
        <h1>Find my order</h1>
        <p>Enter the order number and the email you booked with. You don't need an account.</p>
      </div>
      <div className="narrow"><OrderLookup onFound={setOrder} /></div>
      {order && <div className="found" aria-live="polite"><h2>Your order</h2><Tickets order={order} primary={false} /></div>}
    </div>
  );
}
