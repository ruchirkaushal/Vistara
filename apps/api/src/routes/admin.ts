// Organiser dashboard (accounts with role "admin" and a verified email).
import express from "express";
import db from "../db/index.ts";
import * as catalog from "../lib/catalog.ts";
import * as orders from "../lib/orders.ts";
import * as input from "../lib/eventInput.ts";
import { audit } from "../lib/audit.ts";
import { requireAdmin } from "../lib/auth.ts";
import { newId } from "../lib/ids.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";

const router = express.Router();
router.use(requireAdmin);

const ORDER_STATUSES = ["paid", "refunded"];
const like = (s: string) => "%" + s.replace(/[\\%_]/g, "\\$&") + "%";

router.get("/stats", async (_req, res) => {
  const paid = await db.get("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status = 'paid'");
  const events = await db.all(
    `SELECT e.id, e.title, e.status,
            (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status <> 'refunded') AS sold,
            (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.event_id = e.id AND o.status = 'paid') AS revenue
       FROM events e ORDER BY e.starts_at`);
  res.json({ orders: Number(paid.n), revenue: Number(paid.revenue),
    events: events.map((e: any) => ({ ...e, sold: Number(e.sold), revenue: Number(e.revenue) })) });
});

// ---------- venues and events ----------
router.get("/venues", async (_req, res) => {
  const rows = await db.all(
    "SELECT v.id, v.name, v.city, v.entrance, v.viewer, (SELECT COALESCE(SUM(s.seats), 0) FROM sections s WHERE s.venue_id = v.id) AS seats FROM venues v ORDER BY v.city, v.name");
  res.json({ venues: rows.map((r: any) => ({ ...r, seats: Number(r.seats) })) });
});

router.get("/events", async (_req, res) => {
  const rows = await db.all("SELECT e.id FROM events e ORDER BY e.starts_at DESC");
  const events = await Promise.all(rows.map((r: any) => catalog.getEvent(r.id, { draft: true })));
  res.json({ events });
});

router.post("/events", async (req, res) => {
  const b = req.body || {};
  const venue = await db.get("SELECT id, name FROM venues WHERE id = ?", [String(b.venueId || "")]);
  if (!venue) throw badRequest("Choose a venue from the list", "venueId");
  const category = input.category(b.category);
  const sport = input.VENUE_SPORT[venue.id];
  if (sport && category !== sport && category !== "concert") throw badRequest(`${venue.name} hosts ${sport}, not ${category}`, "category");
  const row = {
    title: input.title(b.title), competition: input.competition(b.competition), subtitle: input.subtitle(b.subtitle),
    startsAt: input.startsAt(b.startsAt), priceFactor: input.priceFactor(b.priceFactor ?? 1), status: input.createStatus(b.status),
  };
  let id = input.eventId(row.title, row.startsAt);
  if (await db.get("SELECT 1 AS x FROM events WHERE id = ?", [id])) id = input.eventId(row.title, row.startsAt, "-" + newId().slice(0, 4));
  const now = Date.now();
  await db.tx(async (t: any) => {
    await t.run(
      `INSERT INTO events (id, category, competition, title, subtitle, venue_id, starts_at, price_factor, presold_pct, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,0,?,?,?)`,
      [id, category, row.competition, row.title, row.subtitle, venue.id, row.startsAt, row.priceFactor, row.status, now, now]);
    await audit(req, "event.create", "event", id, { venueId: venue.id, category, ...row }, t);
  });
  res.status(201).json({ event: await catalog.getEvent(id, { draft: true }) });
});

router.patch("/events/:id", async (req, res) => {
  const current = await catalog.eventRow(req.params.id, { draft: true });
  if (!current) throw notFound("Event not found.");
  const b = req.body || {};
  const changes: Record<string, unknown> = {};
  if (b.title !== undefined) changes.title = input.title(b.title);
  if (b.competition !== undefined) changes.competition = input.competition(b.competition);
  if (b.subtitle !== undefined) changes.subtitle = input.subtitle(b.subtitle);
  if (b.startsAt !== undefined) changes.startsAt = input.startsAt(b.startsAt, { mustBeFuture: Number(current.starts_at) > Date.now() });
  if (b.priceFactor !== undefined) changes.priceFactor = input.priceFactor(b.priceFactor);
  if (b.status !== undefined) {
    if (!input.CREATE_STATUSES.includes(b.status)) throw badRequest("Status must be on_sale or draft (use the cancel action to cancel)", "status");
    changes.status = b.status;
  }
  if (!Object.keys(changes).length) throw badRequest("Send at least one thing to change: title, competition, subtitle, startsAt, priceFactor or status", "body");
  if (current.status === "cancelled" || current.status === "completed") throw conflict(`This event is ${current.status} and can no longer be edited.`, "event_closed");

  const taken = await db.get("SELECT COUNT(*) AS n FROM seat_locks WHERE event_id = ? AND (order_id IS NOT NULL OR expires_at > ?)", [current.id, Date.now()]);
  if (Number(taken.n) > 0) {
    if (changes.priceFactor !== undefined && changes.priceFactor !== Number(current.price_factor))
      throw conflict("Seats are already held or sold at the current prices, so the price factor can no longer change.", "price_locked", "priceFactor");
    if (changes.status === "draft") throw conflict("Seats are already held or sold, so this event cannot go back to draft. Cancel it instead.", "has_bookings", "status");
  }

  await db.tx(async (t: any) => {
    await t.run(
      `UPDATE events SET title = ?, competition = ?, subtitle = ?, starts_at = ?, price_factor = ?, status = ?, updated_at = ? WHERE id = ?`,
      [changes.title ?? current.title, changes.competition ?? current.competition,
        changes.subtitle !== undefined ? changes.subtitle : current.subtitle, changes.startsAt ?? current.starts_at,
        changes.priceFactor ?? current.price_factor, changes.status ?? current.status, Date.now(), current.id]);
    await audit(req, "event.update", "event", current.id, changes, t);
  });
  res.json({ event: await catalog.getEvent(current.id, { draft: true }) });
});

// Safe to call again: if something failed (for example a refund), call it again and only the unfinished orders are retried.
router.post("/events/:id/cancel", async (req, res) => {
  const event = await catalog.getEvent(req.params.id, { draft: true });
  if (!event) throw notFound("Event not found.");
  const alreadyCancelled = event.status === "cancelled";
  await db.tx(async (t: any) => {
    await t.run("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ? AND status <> 'cancelled'", [Date.now(), event.id]);
    // people who are still choosing seats lose their hold; paid seats stay until refunded below
    await t.run("UPDATE holds SET status = 'released' WHERE event_id = ? AND status = 'active'", [event.id]);
    await t.run("DELETE FROM seat_locks WHERE event_id = ? AND order_id IS NULL", [event.id]);
  });
  const rows = await db.all("SELECT order_no FROM orders WHERE event_id = ? AND status = 'paid'", [event.id]);
  const failed: string[] = [];
  for (const r of rows) {
    try {
      await orders.refundOrder(r.order_no);
    } catch (err) {
      console.error("[admin] refund failed while cancelling", event.id, r.order_no, err);
      failed.push(r.order_no);
    }
  }
  await audit(req, "event.cancel", "event", event.id, { alreadyCancelled, refunded: rows.length - failed.length, failed });
  res.json({ ok: failed.length === 0, refunded: rows.length - failed.length, failed });
});

// ---------- orders ----------
router.get("/orders", async (req, res) => {
  const { page, pageSize, offset } = input.page(req.query);
  const where: string[] = [];
  const params: unknown[] = [];
  const q = req.query;
  if (q.event) (where.push("o.event_id = ?"), params.push(String(q.event)));
  if (q.status) {
    if (!ORDER_STATUSES.includes(String(q.status))) throw badRequest(`status must be one of: ${ORDER_STATUSES.join(", ")}`, "status");
    where.push("o.status = ?");
    params.push(String(q.status));
  }
  if (q.q) {
    const text = String(q.q).trim().slice(0, 80);
    where.push("(UPPER(o.order_no) LIKE ? ESCAPE '\\' OR LOWER(o.email) LIKE ? ESCAPE '\\')");
    params.push(like(text.toUpperCase()), like(text.toLowerCase()));
  }
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const total = Number((await db.get(`SELECT COUNT(*) AS n FROM orders o${clause}`, params)).n);
  const rows = await db.all(`SELECT o.order_no FROM orders o${clause} ORDER BY o.created_at DESC, o.order_no LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  res.json({ orders: await Promise.all(rows.map(async (r: any) => orders.publicOrder(await orders.getOrder(r.order_no)))),
    page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) });
});

router.post("/orders/:orderNo/refund", async (req, res) => {
  const orderNo = req.params.orderNo.toUpperCase();
  const before = await orders.getOrder(orderNo);
  const order = await orders.refundOrder(orderNo);
  if (before && before.status !== "refunded") await audit(req, "order.refund", "order", orderNo, { total: before.total, email: before.email });
  res.json({ order: orders.publicOrder(order) });
});

router.post("/check-in", async (req, res) => {
  const code = String((req.body || {}).code || "").trim().toUpperCase();
  const t = await db.get("SELECT * FROM tickets WHERE code = ?", [code]);
  if (!t) throw badRequest("No ticket has this code.", "code", "unknown_ticket");
  // the status condition means two scans at once cannot both pass
  const r = await db.run("UPDATE tickets SET status = 'used', scanned_at = ? WHERE id = ? AND status = 'valid'", [Date.now(), t.id]);
  if (!r.changes) throw badRequest(t.status === "refunded" ? "This ticket was refunded." : "This ticket was already scanned.", "code", "ticket_not_valid");
  const event = await catalog.getEvent(t.event_id, { draft: true });
  await audit(req, "ticket.check_in", "ticket", t.id, { seat: t.seat_label, event: t.event_id });
  res.json({ ok: true, seat: t.seat_label, event: event?.title });
});

// ---------- audit log ----------
router.get("/audit", async (req, res) => {
  const { page, pageSize, offset } = input.page(req.query, { defaultSize: 50 });
  const where: string[] = [];
  const params: unknown[] = [];
  if (req.query.action) (where.push("action = ?"), params.push(String(req.query.action).slice(0, 40)));
  if (req.query.target) (where.push("target_id = ?"), params.push(String(req.query.target).slice(0, 120)));
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const total = Number((await db.get(`SELECT COUNT(*) AS n FROM admin_audit${clause}`, params)).n);
  const rows = await db.all(`SELECT * FROM admin_audit${clause} ORDER BY created_at DESC, id LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  res.json({
    entries: rows.map((r: any) => ({ id: r.id, at: new Date(Number(r.created_at)).toISOString(), actor: r.actor_email, actorId: r.actor_id,
      action: r.action, targetType: r.target_type, targetId: r.target_id, detail: r.detail ? JSON.parse(r.detail) : null, ip: r.ip })),
    page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

export default router;
