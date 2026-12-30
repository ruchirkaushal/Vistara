import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { rupees, seatText, type Order } from "@vistara/shared";

function Qr({ code }: { code: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: 280 }).then(setSrc);
  }, [code]);
  return src ? <img src={src} alt={`QR code for ticket ${code}`} /> : null;
}

export default function Tickets({ order }: { order: Order }) {
  return (
    <>
      <p>Order <b>{order.orderNo}</b> · {order.status === "refunded" ? "Refunded" : "Paid"} {rupees(order.total)}</p>
      {order.tickets.map((t) => (
        <div className={"ticket" + (t.status === "valid" ? "" : " off")} key={t.code}>
          <div>
            <p className="hint">{order.event.competition}</p>
            <h3>{order.event.title}</h3>
            <p>{order.event.when} · {order.event.venue}, {order.event.city}</p>
            <p><b>{order.section.name}</b><br />{seatText(t.seat)} · {order.event.entrance}</p>
            <p className="hint">{order.name} · {t.code} · {t.status}</p>
          </div>
          <Qr code={t.code} />
        </div>
      ))}
    </>
  );
}
