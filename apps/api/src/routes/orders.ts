// =====================================================
// routes/orders.js - buying
//   POST   /api/holds              { eventId, section, seats: ["C-12","C-13"] }  hold seats for 10 minutes
//   GET    /api/holds/:id          the hold with prices and time left (for the checkout page)
//   DELETE /api/holds/:id          let the seats go
//   POST   /api/orders             { holdId, firstName, lastName, email, phone, country, card, exp, cvc, acceptTerms }
//   POST   /api/orders/lookup      { orderNo, email }   "Find my order"
//   GET    /api/orders/mine        orders of the logged-in account
//   GET    /api/orders/:orderNo    one order of the logged-in account
// =====================================================
import express from "express";
import * as orders from "../lib/orders.ts";
import { v } from "../lib/validate.ts";
import { notFound } from "../lib/errors.ts";
import { rateLimit } from "../lib/rateLimit.ts";
import { sendLater } from "../lib/mailer.ts";
import { requireUser } from "../lib/auth.ts";
import { parseBuyer, requireTerms, providerName } from "../lib/payments.ts";
import paymentsRouter from "./payments.ts";
import db from "../db/index.ts";

const router = express.Router();
router.use("/payments", paymentsRouter); // Razorpay: create, verify, webhook

router.post("/holds", rateLimit({ name: "holds", windowMinutes: 10, max: 30 }), async (req, res) => {
  const b = req.body || {};
  const hold = await orders.createHold({
    eventId: b.eventId, section: b.section, seats: b.seats, userId: req.user && req.user.id,
  });
  res.status(201).json({ hold });
});

router.get("/holds/:id", async (req, res) => {
  const hold = await orders.getHold(req.params.id, { userId: req.user && req.user.id, coupon: req.query.coupon });
  if (!hold) throw notFound("Your seat hold was not found. Please pick your seats again.");
  res.json({ hold });
});

router.delete("/holds/:id", async (req, res) => {
  const hold = await orders.getHold(req.params.id, { userId: req.user && req.user.id });
  if (hold) await orders.releaseHold(hold.id);
  res.json({ ok: true });
});

router.post("/orders", rateLimit({ name: "orders", windowMinutes: 10, max: 20 }), async (req, res) => {
  const b = req.body || {};
  // same checks and messages as the checkout form, in the same order
  const buyer = parseBuyer(b);
  const card = { number: v.card(b.card), exp: v.exp(b.exp), cvc: v.cvc(b.cvc) };
  requireTerms(b);
  v.notExpired(card.exp);

  const before = await orders.getHold(b.holdId, { userId: req.user && req.user.id });
  const replay = before?.status === "converted";
  const order = await orders.placeOrder({ holdId: b.holdId, buyer, card, coupon: b.coupon, userId: req.user && req.user.id });
  if (!replay) sendLater(orders.receiptEmail(order)); // a retried click gets the same order, not a second email
  res.status(201).json({ order: orders.publicOrder(order), ...(providerName() === "demo" ? { notice: "Demo payment: nothing is charged." } : {}) });
});

// order number + email must both match (like your track page)
router.post("/orders/lookup", rateLimit({ name: "lookup", windowMinutes: 15, max: 20 }), async (req, res) => {
  const b = req.body || {};
  const orderNo = v.orderNo(b.orderNo);
  const email = v.email(b.email);
  const order = await orders.getOrder(orderNo);
  if (!order || order.email !== email) {
    throw notFound("We could not find that order. Check the number and the email and try again.");
  }
  res.json({ order: orders.publicOrder(order) });
});

router.get("/orders/mine", requireUser, async (req, res) => {
  // orders made while logged in, plus guest orders with the same (verified) email
  const rows = await db.all(
    `SELECT order_no FROM orders
      WHERE user_id = ? OR (? = 1 AND email = ? AND user_id IS NULL)
      ORDER BY created_at DESC LIMIT 100`,
    [req.user.id, req.user.email_verified ? 1 : 0, req.user.email]
  );
  const list = await Promise.all(rows.map((r) => orders.getOrder(r.order_no)));
  res.json({ orders: list.map((o) => orders.publicOrder(o)) });
});

router.get("/orders/:orderNo", requireUser, async (req, res) => {
  const order = await orders.getOrder(String(req.params.orderNo).toUpperCase());
  const allowed =
    order &&
    (order.userId === req.user.id || req.user.role === "admin" || (req.user.email_verified && order.email === req.user.email));
  if (!allowed) throw notFound("Order not found.");
  res.json({ order: orders.publicOrder(order) });
});

export default router;
