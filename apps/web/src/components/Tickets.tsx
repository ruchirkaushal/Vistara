import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { rupees, seatText, type Order } from "@vistara/shared";

type Ticket = Order["tickets"][number];

function Qr({ code, dim }: { code: string; dim: boolean }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: 280 }).then(setSrc);
  }, [code]);
  return src ? <img src={src} alt={`QR code for ticket ${code}`} className={dim ? "dim" : undefined} /> : <span className="skel qr-skel" aria-hidden="true" />;
}

const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

const ics = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

// Calendar file made in the browser. The order has no end time, so the entry is 3 hours long.
function calendarFile(order: Order) {
  const start = new Date(order.event.startsAt);
  const end = new Date(start.getTime() + 3 * 3600_000);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VISTARA//Tickets//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${order.orderNo}@vistara`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${ics(order.event.title)}`, `LOCATION:${ics(`${order.event.venue}, ${order.event.city}`)}`,
    `DESCRIPTION:${ics(`Order ${order.orderNo}. ${order.section.name}. ${order.tickets.map((t) => seatText(t.seat)).join(", ")}. Entrance: ${order.event.entrance}. Show the QR code of each ticket at the gate.`)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > max && line) { ctx.fillText(line, x, y); line = word; y += lh; } else line = test;
  }
  ctx.fillText(line, x, y);
  return y + lh;
}

// One ticket as a PNG picture (details and QR code), drawn on a canvas.
async function ticketImage(order: Order, t: Ticket) {
  const qr = new Image();
  qr.src = await QRCode.toDataURL(t.code, { margin: 1, width: 520 });
  await qr.decode();
  const c = document.createElement("canvas");
  c.width = 900; c.height = 1300;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#EEF1EB"; ctx.fillRect(0, 0, 900, 1300);
  ctx.fillStyle = "#0D2A20"; ctx.fillRect(0, 0, 900, 150);
  ctx.fillStyle = "#F5B93F"; ctx.font = "800 56px Archivo, Arial, sans-serif"; ctx.fillText("VISTARA", 48, 95);
  ctx.fillStyle = "#EEF1EB"; ctx.font = "28px 'Spline Sans', Arial, sans-serif"; ctx.textAlign = "right"; ctx.fillText(order.orderNo, 852, 92); ctx.textAlign = "left";
  ctx.fillStyle = "#4B5B53"; ctx.font = "26px 'Spline Sans', Arial, sans-serif"; ctx.fillText(order.event.competition, 48, 215);
  ctx.fillStyle = "#0D2A20"; ctx.font = "700 52px Archivo, Arial, sans-serif";
  let y = wrap(ctx, order.event.title, 48, 280, 804, 62);
  ctx.font = "30px 'Spline Sans', Arial, sans-serif";
  y = wrap(ctx, order.event.when, 48, y + 8, 804, 40);
  y = wrap(ctx, `${order.event.venue}, ${order.event.city}`, 48, y, 804, 40);
  ctx.font = "600 34px 'Spline Sans', Arial, sans-serif";
  y = wrap(ctx, `${order.section.name} · ${seatText(t.seat)}`, 48, y + 20, 804, 44);
  ctx.font = "28px 'Spline Sans', Arial, sans-serif"; ctx.fillStyle = "#4B5B53";
  y = wrap(ctx, `Entrance: ${order.event.entrance}`, 48, y, 804, 38);
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(170, 740, 560, 560); // white card keeps the QR readable
  ctx.drawImage(qr, 190, 760, 520, 520);
  ctx.fillStyle = "#0D2A20"; ctx.font = "600 28px 'Spline Sans', Arial, sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`${order.name} · ${t.code}`, 450, Math.min(y + 40, 730));
  ctx.textAlign = "left";
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("no image"))), "image/png"));
}

export default function Tickets({ order, primary = true }: { order: Order; primary?: boolean }) {
  const [note, setNote] = useState<{ ok: boolean; text: string }>();
  const [saving, setSaving] = useState("");
  const refunded = order.status === "refunded";
  const canCalendar = !refunded && order.event.status !== "cancelled";

  const save = async (t: Ticket) => {
    setSaving(t.code);
    setNote(undefined);
    try {
      download(await ticketImage(order, t), `VISTARA-${t.code}.png`);
      setNote({ ok: true, text: `Saved ${seatText(t.seat)} as a picture.` });
    } catch {
      setNote({ ok: false, text: "We could not save the picture. Take a screenshot of the ticket instead." });
    }
    setSaving("");
  };
  const n = order.tickets.length;
  return (
    <section className="tickets" aria-label="Your tickets">
      <div className="order-line">
        <p>Order <b>{order.orderNo}</b> · {n} {n === 1 ? "ticket" : "tickets"} · {refunded ? <span className="chip-status off">Refunded</span> : <span className="chip-status ok">Paid {rupees(order.total)}</span>}</p>
        {canCalendar && (
          <button type="button" className={"btn " + (primary ? "btn-gold" : "btn-dark")} onClick={() => { download(calendarFile(order), `VISTARA-${order.orderNo}.ics`); setNote({ ok: true, text: "Calendar file downloaded. Open it to add the match to your calendar." }); }}>Add to calendar</button>
        )}
      </div>
      {note && <p className={"note " + (note.ok ? "success" : "error")} role={note.ok ? "status" : "alert"}>{note.text}</p>}
      {order.event.status === "cancelled" && <p className="note error" role="alert">This event was cancelled. Paid orders are refunded.</p>}
      {order.tickets.map((t) => (
        <div className={"ticket" + (t.status === "valid" ? "" : " off")} key={t.code}>
          <div>
            <p className="hint">{order.event.competition}</p>
            <h3>{order.event.title}</h3>
            <p>{order.event.when} · {order.event.venue}, {order.event.city}</p>
            <p><b>{order.section.name}</b><br />{seatText(t.seat)} · {order.event.entrance}</p>
            <p className="hint">{order.name} · {t.code} · <span className={"chip-status " + (t.status === "valid" ? "ok" : "off")}>{t.status === "valid" ? "Valid" : t.status === "used" ? "Used" : "Refunded"}</span></p>
            {t.status === "valid" && <button type="button" className="btn btn-dark btn-small" disabled={saving === t.code} onClick={() => save(t)}>{saving === t.code ? "Saving…" : `Save ticket (${seatText(t.seat)})`}</button>}
          </div>
          <Qr code={t.code} dim={t.status !== "valid"} />
        </div>
      ))}
      {!refunded && n > 0 && (
        <div className="panel next">
          <h2>What happens next</h2>
          <ol>
            <li>Go to the entrance shown on your ticket: <b>{order.event.entrance}</b>.</li>
            <li>Show the QR code of each ticket at the gate. Every code can be scanned once.</li>
            <li>Save the tickets as pictures, in case the signal at the ground is poor.</li>
          </ol>
        </div>
      )}
    </section>
  );
}
