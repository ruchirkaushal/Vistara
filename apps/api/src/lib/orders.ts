// Holding seats, turning a hold into a paid order, refunds.
// All money is worked out here from database prices; the browser only says which seats it wants.
import config from "../config.ts";
import db from "../db/index.ts";
import * as catalog from "./catalog.ts";
import * as payments from "./payments.ts";
import { sendLater, receiptHtml, refundHtml } from "./mailer.ts";
import { publish } from "./live.ts";
import { newId, orderNumber, ticketCode } from "./ids.ts";
import { badRequest, notFound, conflict, ApiError } from "./errors.ts";
import { COUPONS, rupees, seatText, type Hold, type Order } from "@vistara/shared";

export function quote(seats: { price: number }[], code?: string | null) {
  const subtotal = seats.reduce((a, s) => a + s.price, 0);
  const bookingFee = seats.length * config.bookingFee;
  let discount = 0;
  let coupon: string | null = null;
  if (code) {
    const key = String(code).trim().toUpperCase();
    const c = Object.hasOwn(COUPONS, key) ? COUPONS[key] : null;
    if (!c) throw badRequest("That coupon code does not exist.", "coupon", "bad_coupon");
    if (seats.length < c.minSeats) throw badRequest(`${key} needs at least ${c.minSeats} seats.`, "coupon", "bad_coupon");
    coupon = key;
    discount = Math.min(c.maxOff, Math.floor((subtotal * c.percent) / 100));
  }
  return { subtotal, bookingFee, discount, coupon, total: subtotal + bookingFee - discount };
}

export async function createHold({ eventId, section, seats, userId }: any): Promise<Hold> {
  const event = await catalog.getEvent(eventId);
  if (!event) throw notFound("We could not find that event.");
  if (!event.onSale) throw conflict("Tickets for this event are not on sale.", "not_on_sale");
  if (!Array.isArray(seats) || seats.length === 0) throw badRequest("Pick at least one seat.", "seats");
  if (seats.length > config.maxSeatsPerOrder) {
    throw badRequest(`You can buy up to ${config.maxSeatsPerOrder} seats in one order.`, "seats", "too_many_seats");
  }
  const map = await catalog.seatMap(event.id, section);
  if (!map) throw badRequest("Choose a section first.", "section");
  const all = new Map(map.rows.flatMap((r) => r.seats).map((s) => [s.label, s]));
  const picked: { label: string; price: number }[] = [];
  for (const raw of seats) {
    const label = String(raw).toUpperCase();
    const seat = all.get(label);
    if (!seat) throw badRequest(`Seat ${label.slice(0, 10)} does not exist in this section.`, "seats");
    if (picked.some((p) => p.label === label)) throw badRequest("The same seat was picked twice.", "seats");
    if (seat.status !== "free") throw conflict(`${seatText(label)} is already taken. Please pick another seat.`, "seat_taken", "seats");
    picked.push({ label, price: seat.price });
  }

  const now = Date.now();
  const id = newId();
  const code = map.section.code;
  const expiresAt = now + config.holdMinutes * 60 * 1000;
  await db.tx(async (t: any) => {
    await t.run("DELETE FROM seat_locks WHERE event_id = ? AND section_code = ? AND order_id IS NULL AND expires_at <= ?", [event.id, code, now]);
    await t.run(
      "INSERT INTO holds (id, user_id, event_id, section_code, seats_json, status, expires_at, created_at) VALUES (?,?,?,?,?,?,?,?)",
      [id, userId || null, event.id, code, JSON.stringify(picked), "active", expiresAt, now]);
    for (const s of picked) {
      // the primary key refuses a seat that someone else already has
      const r = await t.run(
        "INSERT INTO seat_locks (event_id, section_code, seat_label, hold_id, order_id, expires_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING",
        [event.id, code, s.label, id, null, expiresAt]);
      if (!r.changes) throw conflict(`${seatText(s.label)} was just taken by someone else. Please pick another seat.`, "seat_taken", "seats");
    }
  });
  publish(event.id, code, picked.map((s) => s.label), "taken");
  return (await getHold(id, { userId }))!;
}

export async function getHold(id: string, { userId, coupon }: any = {}): Promise<Hold | null> {
  const h = await db.get("SELECT * FROM holds WHERE id = ?", [String(id || "")]);
  if (!h) return null;
  if (h.user_id && h.user_id !== userId) return null; // a logged-in buyer's hold is theirs only
  const event = (await catalog.getEvent(h.event_id))!;
  const section = await db.get("SELECT code, name FROM sections WHERE venue_id = ? AND code = ?", [event.venueId, h.section_code]);
  const seats = JSON.parse(h.seats_json);
  const expired = h.status === "active" && Number(h.expires_at) <= Date.now();
  return {
    id: h.id,
    status: expired ? "expired" : h.status,
    expiresAt: new Date(Number(h.expires_at)).toISOString(),
    secondsLeft: Math.max(0, Math.floor((Number(h.expires_at) - Date.now()) / 1000)),
    event, section: { code: section.code, name: section.name }, seats,
    ...quote(seats, coupon),
  };
}

export async function releaseHold(id: string) {
  const h = await db.get("SELECT * FROM holds WHERE id = ?", [id]);
  const released = await db.tx(async (t: any) => {
    const r = await t.run("UPDATE holds SET status = 'released' WHERE id = ? AND status = 'active'", [id]);
    if (r.changes) await t.run("DELETE FROM seat_locks WHERE hold_id = ? AND order_id IS NULL", [id]);
    return r.changes > 0;
  });
  if (released) publish(h.event_id, h.section_code, JSON.parse(h.seats_json).map((s: any) => s.label), "free");
}

export async function placeOrder({ holdId, buyer, card, coupon, userId, paid }: any): Promise<Order> {
  const hold = await getHold(holdId, { userId, coupon });
  if (!hold) throw notFound("Your seat hold was not found. Please pick your seats again.");
  const expiredText = "Your time ran out and the seats were released. Please pick again.";
  if (hold.status === "converted") {
    // double click / retry: hand back the order that was already placed for this hold (same buyer email only)
    const prior = await db.get("SELECT order_no, email FROM orders WHERE hold_id = ?", [hold.id]);
    if (prior && prior.email === buyer.email && !paid) return (await getOrder(prior.order_no))!;
    throw conflict("This hold is already paid for.", "already_paid");
  }
  if (hold.status !== "active") throw conflict(expiredText, "hold_expired");

  // `paid` = a payment already captured by the provider (Razorpay); otherwise the demo provider takes it now
  const payment = paid || (await payments.charge({ amount: hold.total, currency: "INR", card }));
  const id = newId();
  let orderNo = "";
  const now = Date.now();
  try {
    await db.tx(async (t: any) => {
      const mine = await t.get("SELECT COUNT(*) AS n FROM seat_locks WHERE hold_id = ? AND order_id IS NULL AND expires_at > ?", [hold.id, now]);
      if (Number(mine.n) !== hold.seats.length) throw conflict(expiredText, "hold_expired");
      const claimed = await t.run("UPDATE holds SET status = 'converted' WHERE id = ? AND status = 'active'", [hold.id]);
      if (!claimed.changes) throw conflict("This hold is already paid for.", "already_paid");
      for (let attempt = 0; attempt < 10 && !orderNo; attempt++) {
        const candidate = orderNumber();
        if (!(await t.get("SELECT 1 AS x FROM orders WHERE order_no = ?", [candidate]))) orderNo = candidate;
      }
      if (!orderNo) throw new ApiError(500, "order_number", "Could not make an order number. Please try again.");
      await t.run(
        `INSERT INTO orders (id, order_no, user_id, hold_id, event_id, section_code, first_name, last_name, email, phone, country,
                             seats_subtotal, booking_fee, discount, coupon, total, status, payment_provider, payment_ref, card_last4, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, orderNo, userId || null, hold.id, hold.event.id, hold.section.code, buyer.firstName, buyer.lastName, buyer.email, buyer.phone,
          buyer.country, hold.subtotal, hold.bookingFee, hold.discount, hold.coupon, hold.total, "paid", payment.provider, payment.reference, payment.last4, now]);
      for (const s of hold.seats) {
        await t.run("INSERT INTO tickets (id, order_id, event_id, seat_label, price, code, status) VALUES (?,?,?,?,?,?,?)",
          [newId(), id, hold.event.id, s.label, s.price, ticketCode(), "valid"]);
      }
      await t.run("UPDATE seat_locks SET order_id = ?, hold_id = NULL, expires_at = NULL WHERE hold_id = ?", [id, hold.id]);
    });
  } catch (err) {
    // charged but not saved: give the money back
    await payments.refund({ provider: payment.provider, reference: payment.reference, amount: hold.total }).catch((e) =>
      console.error("[payments] refund after failed order did not work", payment.reference, e));
    throw err;
  }
  return (await getOrder(orderNo))!;
}

export async function getOrder(orderNo: string): Promise<(Order & { userId: string | null }) | null> {
  const o = await db.get("SELECT * FROM orders WHERE order_no = ?", [orderNo]);
  if (!o) return null;
  const event = (await catalog.getEvent(o.event_id))!;
  const section = await db.get("SELECT code, name FROM sections WHERE venue_id = ? AND code = ?", [event.venueId, o.section_code]);
  const tickets = await db.all("SELECT seat_label, price, code, status FROM tickets WHERE order_id = ? ORDER BY seat_label", [o.id]);
  return {
    orderNo: o.order_no, status: o.status, name: `${o.first_name} ${o.last_name}`, email: o.email,
    event, section: { code: section.code, name: section.name },
    tickets: tickets.map((t: any) => ({ seat: t.seat_label, price: Number(t.price), code: t.code, status: t.status })),
    subtotal: Number(o.seats_subtotal), bookingFee: Number(o.booking_fee), discount: Number(o.discount), coupon: o.coupon,
    total: Number(o.total), cardLast4: o.card_last4, createdAt: new Date(Number(o.created_at)).toISOString(), userId: o.user_id,
  };
}

export const publicOrder = (order: any) => {
  if (!order) return null;
  const { userId, ...rest } = order;
  return rest;
};

export async function refundOrder(orderNo: string) {
  const o = await db.get("SELECT * FROM orders WHERE order_no = ?", [orderNo]);
  if (!o) throw notFound("Order not found.");
  if (o.status === "refunded") return getOrder(orderNo);
  await payments.refund({ provider: o.payment_provider, reference: o.payment_ref, amount: o.total });
  const seats = await db.all("SELECT seat_label FROM seat_locks WHERE order_id = ?", [o.id]);
  await db.tx(async (t: any) => {
    await t.run("UPDATE orders SET status = 'refunded', refunded_at = ? WHERE id = ?", [Date.now(), o.id]);
    await t.run("UPDATE tickets SET status = 'refunded' WHERE order_id = ?", [o.id]);
    await t.run("DELETE FROM seat_locks WHERE order_id = ?", [o.id]);
  });
  publish(o.event_id, o.section_code, seats.map((s: any) => s.seat_label), "free");
  const done = (await getOrder(orderNo))!;
  sendLater(refundEmail(done));
  return done;
}

export function refundEmail(order: Order) {
  return {
    to: order.email,
    subject: `Refund for VISTARA order ${order.orderNo}`,
    text: `Hi ${order.name},\n\nWe refunded order ${order.orderNo} (${order.event.title}).\nAmount: ${rupees(order.total)}\n\nThe money goes back to your original payment method. Banks usually take 5 to 7 working days.`,
    html: refundHtml({ name: order.name, orderNo: order.orderNo, total: rupees(order.total), eventTitle: order.event.title }),
  };
}

export function receiptEmail(order: Order) {
  return {
    to: order.email,
    subject: `Your VISTARA order ${order.orderNo}`,
    text: `Hi ${order.name},\n\nYour seats are booked.\n\n${order.event.title}\n${order.event.competition}\n${order.event.when} · ${order.event.venue}, ${order.event.city}\n\n` +
      `${order.section.name}\n${order.tickets.map((t) => `${seatText(t.seat)}: ${t.code}`).join("\n")}\n\nEntrance: ${order.event.entrance}\nPaid: ${rupees(order.total)}\n\n` +
      `Order number: ${order.orderNo}\nYour tickets with QR codes: ${config.appUrl}/order/${order.orderNo}`,
    html: receiptHtml({ name: order.name, orderNo: order.orderNo, total: rupees(order.total), event: order.event, section: order.section,
      seats: order.tickets.map((t) => seatText(t.seat)) }),
  };
}
