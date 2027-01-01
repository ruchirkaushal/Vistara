// =====================================================
// routes/payments.ts - Razorpay payments (mounted under /api/payments by routes/orders.ts)
//   POST /api/payments/create   { holdId, firstName, lastName, email, phone, country, acceptTerms, coupon }
//   POST /api/payments/verify   { razorpayOrderId, razorpayPaymentId, razorpaySignature }
//   POST /api/payments/webhook  (called by Razorpay; signed with X-Razorpay-Signature)
// =====================================================
import express from "express";
import { parseBuyer, requireTerms } from "../lib/payments.ts";
import { rateLimit } from "../lib/rateLimit.ts";
import { ApiError } from "../lib/errors.ts";
import * as rz from "../lib/razorpay.ts";
import * as orders from "../lib/orders.ts";

const router = express.Router();

router.post("/create", rateLimit({ name: "pay-create", windowMinutes: 10, max: 20 }), async (req: any, res) => {
  const b = req.body || {};
  const buyer = parseBuyer(b);
  requireTerms(b);
  const out = await rz.createPayment({ holdId: b.holdId, buyer, coupon: b.coupon, userId: req.user && req.user.id });
  res.status(201).json(out);
});

router.post("/verify", rateLimit({ name: "pay-verify", windowMinutes: 10, max: 30 }), async (req: any, res) => {
  const { order, created } = await rz.verifyPayment(req.body || {});
  res.status(created ? 201 : 200).json({ order: orders.publicOrder(order) });
});

// Needs the exact bytes Razorpay signed. app.ts should keep them: see docs/payments.md ("raw body").
router.post("/webhook", async (req: any, res) => {
  const raw = req.rawBody ?? (Buffer.isBuffer(req.body) ? req.body : null);
  if (!raw) {
    if (!req.body || typeof req.body !== "object") throw new ApiError(400, "bad_request", "Empty body.");
    console.warn("[razorpay] webhook: no raw body kept, re-serialising the JSON (see docs/payments.md)");
  }
  const result = await rz.handleWebhook(raw ?? JSON.stringify(req.body), String(req.get("x-razorpay-signature") || ""), String(req.get("x-razorpay-event-id") || ""));
  res.json({ ok: true, ...result });
});

export default router;
