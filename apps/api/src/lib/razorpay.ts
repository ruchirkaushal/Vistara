// =====================================================
// razorpay.ts - Razorpay Orders API + verification, no SDK (fetch + node:crypto).
// Flow: create() -> browser pays in Razorpay Checkout -> verify() (or the webhook) -> order placed once.
// Secrets are read from the environment and are never logged or returned.
// =====================================================
import crypto from "node:crypto";
import db from "../db/index.ts";
import * as orders from "./orders.ts";
import { providerName } from "./payments.ts";
import { sendLater } from "./mailer.ts";
import { publish } from "./live.ts";
import { ApiError, conflict, notFound } from "./errors.ts";

const API = "https://api.razorpay.com/v1";
const GRACE_MS = 3 * 60 * 1000; // a hold is extended to at most 3 minutes from now while payment is in flight
const MAX_ATTEMPTS_PER_HOLD = 3;

// ---------- config ----------
const keys = () => ({
  id: process.env.RAZORPAY_KEY_ID || "",
  secret: process.env.RAZORPAY_KEY_SECRET || "",
  webhook: process.env.RAZORPAY_WEBHOOK_SECRET || "",
});

export function assertReady(needWebhook = false) {
  const k = keys();
  if (providerName() !== "razorpay") {
    throw new ApiError(503, "payments_unavailable", "Online payments are not switched on for this site yet.");
  }
  if (!k.id || !k.secret || (needWebhook && !k.webhook)) {
    throw new ApiError(503, "payments_unavailable", "Online payments are not set up yet. Please try again later.");
  }
  return k;
}

async function rzp(method: string, path: string, body?: unknown) {
  const k = keys();
  let res: Response;
  try {
    res = await fetch(API + path, {
      method,
      headers: {
        Authorization: "Basic " + Buffer.from(`${k.id}:${k.secret}`).toString("base64"),
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError(502, "payment_provider_unreachable", "We could not reach the payment service. Please try again.");
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[razorpay] ${method} ${path} -> ${res.status} ${data?.error?.code || ""}`);
    throw new ApiError(502, "payment_provider_error", data?.error?.description || "The payment service refused the request.");
  }
  return data;
}

// ---------- tables (created lazily, safe on SQLite, Postgres and PGlite) ----------
let tablesReady: Promise<void> | null = null;
export function ensurePaymentTables() {
  if (!tablesReady) {
    tablesReady = (async () => {
      await db.ready();
      await db.exec(`CREATE TABLE IF NOT EXISTS payments (
        razorpay_order_id   TEXT PRIMARY KEY,
        hold_id             TEXT NOT NULL,
        amount              BIGINT NOT NULL,
        currency            TEXT NOT NULL,
        status              TEXT NOT NULL,
        buyer_json          TEXT NOT NULL,
        coupon              TEXT,
        user_id             TEXT,
        razorpay_payment_id TEXT UNIQUE,
        order_no            TEXT,
        refund_id           TEXT,
        created_at          BIGINT NOT NULL,
        updated_at          BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS payments_hold ON payments(hold_id);
      CREATE TABLE IF NOT EXISTS payment_webhook_events (
        id         TEXT PRIMARY KEY,
        event      TEXT NOT NULL,
        created_at BIGINT NOT NULL
      );`);
      startReaper();
    })().catch((e) => {
      tablesReady = null;
      throw e;
    });
  }
  return tablesReady;
}

// ---------- signatures ----------
const hmac = (secret: string, data: string | Buffer) => crypto.createHmac("sha256", secret).update(data).digest("hex");
export function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(String(a || ""), "utf8");
  const y = Buffer.from(String(b || ""), "utf8");
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
export const checkoutSignatureOk = (orderId: string, paymentId: string, signature: string, secret: string) =>
  safeEqualHex(hmac(secret, `${orderId}|${paymentId}`), signature);
export const webhookSignatureOk = (raw: string | Buffer, signature: string, secret: string) => safeEqualHex(hmac(secret, raw), signature);

// ---------- (a) create ----------
export async function createPayment({ holdId, buyer, coupon, userId }: any) {
  const k = assertReady();
  await ensurePaymentTables();
  const hold = await orders.getHold(holdId, { userId, coupon });
  if (!hold) throw notFound("Your seat hold was not found. Please pick your seats again.");
  if (hold.status === "converted") throw conflict("This hold is already paid for.", "already_paid");
  if (hold.status !== "active") throw conflict("Your time ran out and the seats were released. Please pick again.", "hold_expired");
  if (!(hold.total > 0)) throw new ApiError(400, "bad_amount", "Nothing to pay.");
  const amount = hold.total * 100; // paise
  const now = Date.now();
  const buyerJson = JSON.stringify(buyer);

  const existing = await db.all("SELECT * FROM payments WHERE hold_id = ? ORDER BY created_at DESC", [hold.id]);
  if (existing.some((p: any) => p.order_no)) throw conflict("This hold is already paid for.", "already_paid");
  const reusable = existing.find((p: any) => p.status === "created" && Number(p.amount) === amount && (p.coupon || null) === (hold.coupon || null));
  let razorpayOrderId: string;
  if (reusable) {
    razorpayOrderId = reusable.razorpay_order_id;
    await db.run("UPDATE payments SET buyer_json = ?, user_id = ?, updated_at = ? WHERE razorpay_order_id = ?", [buyerJson, userId || null, now, razorpayOrderId]);
  } else {
    if (existing.length >= MAX_ATTEMPTS_PER_HOLD) {
      throw new ApiError(429, "too_many_payment_attempts", "Too many payment attempts for these seats. Please pick your seats again.");
    }
    const o = await rzp("POST", "/orders", {
      amount, currency: "INR", receipt: String(hold.id).slice(0, 40), notes: { hold_id: hold.id },
    });
    razorpayOrderId = o.id;
    await db.run(
      `INSERT INTO payments (razorpay_order_id, hold_id, amount, currency, status, buyer_json, coupon, user_id, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [razorpayOrderId, hold.id, amount, "INR", "created", buyerJson, hold.coupon || null, userId || null, now, now]);
  }
  const expiresAt = await extendHold(hold.id, now);
  return { keyId: k.id, razorpayOrderId, amount, currency: "INR", holdExpiresAt: new Date(expiresAt).toISOString() };
}

// Never longer than now + GRACE_MS, and never shorter than it already was.
async function extendHold(holdId: string, now: number) {
  const until = now + GRACE_MS;
  const h = await db.get("SELECT expires_at FROM holds WHERE id = ? AND status = 'active'", [holdId]);
  if (!h || Number(h.expires_at) >= until) return h ? Number(h.expires_at) : until;
  await db.run("UPDATE holds SET expires_at = ? WHERE id = ? AND status = 'active'", [until, holdId]);
  await db.run("UPDATE seat_locks SET expires_at = ? WHERE hold_id = ? AND order_id IS NULL", [until, holdId]);
  return until;
}

// ---------- (b)/(c) finalize: the one place that turns a paid Razorpay payment into an order ----------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function finalizePayment(razorpayOrderId: string, paymentId: string) {
  await ensurePaymentTables();
  const row = await db.get("SELECT * FROM payments WHERE razorpay_order_id = ?", [razorpayOrderId]);
  if (!row) throw notFound("We do not know this payment.");

  if (row.order_no) {
    // a second payment id for an order we already fulfilled = the customer paid twice: give the extra one back
    if (row.razorpay_payment_id && row.razorpay_payment_id !== paymentId) await refundExtra(paymentId, Number(row.amount));
    return { order: (await orders.getOrder(row.order_no))!, created: false };
  }

  const pay = await rzp("GET", `/payments/${encodeURIComponent(paymentId)}`);
  if (pay.order_id !== razorpayOrderId || Number(pay.amount) !== Number(row.amount) || pay.currency !== row.currency) {
    throw new ApiError(400, "payment_mismatch", "This payment does not match the order.");
  }
  if (pay.status === "authorized") await rzp("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: Number(row.amount), currency: row.currency });
  else if (pay.status !== "captured") throw new ApiError(402, "payment_not_completed", "The payment was not completed.");

  const now = Date.now();
  const claim = await db.run(
    `UPDATE payments SET status = 'placing', razorpay_payment_id = ?, updated_at = ?
      WHERE razorpay_order_id = ? AND order_no IS NULL AND (status <> 'placing' OR updated_at < ?)`,
    [paymentId, now, razorpayOrderId, now - 60000]);
  if (!claim.changes) {
    // someone else (browser vs webhook) is placing it right now: wait for their result
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const r = await db.get("SELECT order_no FROM payments WHERE razorpay_order_id = ?", [razorpayOrderId]);
      if (r?.order_no) return { order: (await orders.getOrder(r.order_no))!, created: false };
    }
    throw new ApiError(409, "payment_in_progress", "Your payment is being processed. Check your email or 'Find my order' in a minute.");
  }

  const buyer = JSON.parse(row.buyer_json);
  try {
    const hold = await orders.getHold(row.hold_id, { userId: row.user_id, coupon: row.coupon });
    if (!hold) throw notFound("Your seat hold was not found.");
    if (hold.total * 100 !== Number(row.amount)) throw conflict("The price changed while you were paying.", "price_changed");
    await extendHold(row.hold_id, now); // the customer did pay: keep the seats a little longer so the order can be saved
    const order = await orders.placeOrder({
      holdId: row.hold_id, buyer, coupon: row.coupon, userId: row.user_id,
      paid: { provider: "razorpay", reference: paymentId, last4: pay.card?.last4 || null },
    });
    await db.run("UPDATE payments SET status = 'paid', order_no = ?, updated_at = ? WHERE razorpay_order_id = ?", [order.orderNo, Date.now(), razorpayOrderId]);
    sendLater(orders.receiptEmail(order));
    return { order, created: true };
  } catch (err) {
    // the seats are gone: give the money back. (placeOrder may already have refunded it; a second refund is refused by Razorpay and ignored.)
    const refundId = await refundPayment(paymentId, Number(row.amount) / 100).then((r) => r.id).catch(() => null);
    await db.run("UPDATE payments SET status = 'refunded_unplaced', refund_id = COALESCE(?, refund_id), updated_at = ? WHERE razorpay_order_id = ?",
      [refundId, Date.now(), razorpayOrderId]);
    throw err;
  }
}

async function refundExtra(paymentId: string, amount: number) {
  await refundPayment(paymentId, amount / 100).catch((e) => console.error("[razorpay] duplicate payment refund failed", paymentId, e?.message));
}

export async function verifyPayment({ razorpayOrderId, razorpayPaymentId, razorpaySignature }: any) {
  const k = assertReady();
  for (const x of [razorpayOrderId, razorpayPaymentId, razorpaySignature]) {
    if (typeof x !== "string" || !x || x.length > 100) throw new ApiError(400, "bad_payment", "The payment details are incomplete.");
  }
  if (!checkoutSignatureOk(razorpayOrderId, razorpayPaymentId, razorpaySignature, k.secret)) {
    throw new ApiError(400, "bad_signature", "We could not confirm this payment.");
  }
  return finalizePayment(razorpayOrderId, razorpayPaymentId);
}

// ---------- refunds ----------
// amount in rupees (like orders.total)
export async function refundPayment(paymentId: string, amountRupees: number) {
  assertReady();
  await ensurePaymentTables();
  const r = await rzp("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: Math.round(amountRupees * 100) });
  await db.run("UPDATE payments SET refund_id = ?, updated_at = ? WHERE razorpay_payment_id = ?", [r.id, Date.now(), paymentId]);
  return r;
}

// ---------- (c) webhook ----------
export async function handleWebhook(raw: string | Buffer, signature: string, eventId: string) {
  const k = assertReady(true);
  if (!webhookSignatureOk(raw, signature, k.webhook)) throw new ApiError(400, "bad_signature", "Bad signature.");
  await ensurePaymentTables();
  const evt = JSON.parse(Buffer.isBuffer(raw) ? raw.toString("utf8") : raw);
  const id = eventId || `${evt.event}:${evt.payload?.payment?.entity?.id || evt.payload?.refund?.entity?.id || evt.created_at}`;
  if (await db.get("SELECT 1 AS x FROM payment_webhook_events WHERE id = ?", [id])) return { handled: "duplicate" };

  const pay = evt.payload?.payment?.entity;
  let handled = "ignored";
  if (evt.event === "payment.captured" && pay?.order_id) {
    try {
      const r = await finalizePayment(pay.order_id, pay.id);
      handled = r.created ? "order_created" : "already_done";
    } catch (err) {
      if (err instanceof ApiError && err.status < 500 && (err as any).code !== "payment_in_progress") handled = "not_fulfilled:" + (err as any).code; // final answer: do not make Razorpay retry
      else throw err;
    }
  } else if (evt.event === "payment.failed" && pay?.order_id) {
    await db.run("UPDATE payments SET status = 'failed', updated_at = ? WHERE razorpay_order_id = ? AND order_no IS NULL AND status IN ('created','failed')", [Date.now(), pay.order_id]);
    handled = "marked_failed";
  } else if (evt.event === "refund.processed") {
    const rf = evt.payload?.refund?.entity;
    if (rf?.payment_id) {
      await db.run("UPDATE payments SET refund_id = ?, updated_at = ? WHERE razorpay_payment_id = ?", [rf.id, Date.now(), rf.payment_id]);
      await markRefundedFromProvider(rf.payment_id);
      handled = "refund_recorded";
    }
  }
  await db.run("INSERT INTO payment_webhook_events (id, event, created_at) VALUES (?,?,?) ON CONFLICT DO NOTHING", [id, String(evt.event).slice(0, 60), Date.now()]);
  return { handled };
}

// a refund made from the Razorpay dashboard: reflect it on our order and free the seats
async function markRefundedFromProvider(paymentId: string) {
  const o = await db.get("SELECT * FROM orders WHERE payment_provider = 'razorpay' AND payment_ref = ? AND status = 'paid'", [paymentId]);
  if (!o) return;
  const seats = await db.all("SELECT seat_label FROM seat_locks WHERE order_id = ?", [o.id]);
  await db.tx(async (t: any) => {
    await t.run("UPDATE orders SET status = 'refunded', refunded_at = ? WHERE id = ?", [Date.now(), o.id]);
    await t.run("UPDATE tickets SET status = 'refunded' WHERE order_id = ?", [o.id]);
    await t.run("DELETE FROM seat_locks WHERE order_id = ?", [o.id]);
  });
  publish(o.event_id, o.section_code, seats.map((s: any) => s.seat_label), "free");
  const done = await orders.getOrder(o.order_no);
  if (done) sendLater(orders.refundEmail(done));
}

// ---------- (e) reaper ----------
export async function reapOnce(now = Date.now()) {
  // unpaid attempts older than 30 minutes
  await db.run("UPDATE payments SET status = 'expired', updated_at = ? WHERE status IN ('created','failed') AND created_at < ?", [now, now - 30 * 60000]);
  // holds that ran out more than the grace ago and were never paid: let the seats go
  const stale = await db.all(
    `SELECT h.id FROM holds h WHERE h.status = 'active' AND h.expires_at < ?
       AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.hold_id = h.id AND p.status IN ('placing') )`, [now - 60000]);
  for (const h of stale) await orders.releaseHold(h.id).catch(() => {});
  return stale.length;
}
let reaper: any = null;
function startReaper() {
  if (reaper || providerName() !== "razorpay") return;
  reaper = setInterval(() => void reapOnce().catch((e) => console.error("[razorpay] reaper", e?.message)), 60000);
  reaper.unref();
}
