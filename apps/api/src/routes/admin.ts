// Organiser dashboard (accounts with role "admin").
import express from "express";
import db from "../db/index.ts";
import * as catalog from "../lib/catalog.ts";
import * as orders from "../lib/orders.ts";
import { requireAdmin } from "../lib/auth.ts";
import { badRequest, notFound } from "../lib/errors.ts";

const router = express.Router();
router.use(requireAdmin);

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

router.get("/orders", async (_req, res) => {
  const rows = await db.all("SELECT order_no FROM orders ORDER BY created_at DESC LIMIT 100");
  res.json({ orders: await Promise.all(rows.map(async (r: any) => orders.publicOrder(await orders.getOrder(r.order_no)))) });
});

router.post("/orders/:orderNo/refund", async (req, res) => {
  res.json({ order: orders.publicOrder(await orders.refundOrder(req.params.orderNo.toUpperCase())) });
});

router.post("/events/:id/cancel", async (req, res) => {
  const event = await catalog.getEvent(req.params.id);
  if (!event) throw notFound("Event not found.");
  await db.run("UPDATE events SET status = 'cancelled' WHERE id = ?", [event.id]);
  const rows = await db.all("SELECT order_no FROM orders WHERE event_id = ? AND status = 'paid'", [event.id]);
  for (const r of rows) await orders.refundOrder(r.order_no);
  res.json({ ok: true, refunded: rows.length });
});

router.post("/check-in", async (req, res) => {
  const code = String((req.body || {}).code || "").trim().toUpperCase();
  const t = await db.get("SELECT * FROM tickets WHERE code = ?", [code]);
  if (!t) throw badRequest("No ticket has this code.", "code", "unknown_ticket");
  // the status condition means two scans at once cannot both pass
  const r = await db.run("UPDATE tickets SET status = 'used', scanned_at = ? WHERE id = ? AND status = 'valid'", [Date.now(), t.id]);
  if (!r.changes) throw badRequest(t.status === "refunded" ? "This ticket was refunded." : "This ticket was already scanned.", "code", "ticket_not_valid");
  const event = await catalog.getEvent(t.event_id);
  res.json({ ok: true, seat: t.seat_label, event: event?.title });
});

export default router;
