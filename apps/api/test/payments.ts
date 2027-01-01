// Razorpay flow against a fake Razorpay + demo provider checks.
// Run: DATABASE_URL=pglite://memory node --disable-warning=ExperimentalWarning apps/api/test/payments.ts
import assert from "node:assert/strict";
import crypto from "node:crypto";
process.env.SQLITE_PATH ||= ":memory:";
process.env.DISABLE_RATE_LIMIT = "true";
process.env.VITE_FIREBASE_PROJECT_ID = "";
process.env.RESEND_API_KEY = "";
process.env.PAYMENT_PROVIDER = "razorpay";
process.env.RAZORPAY_KEY_ID = "rzp_test_key";
process.env.RAZORPAY_KEY_SECRET = "test_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "hook_secret";

const { createApp } = await import("../src/app.ts");
const db = (await import("../src/db/index.ts")).default;
const mailer = await import("../src/lib/mailer.ts");
console.log = ((log) => (...a: any[]) => String(a[0]).startsWith("\n[email]") || log(...a))(console.log);

const calls: { method: string; path: string; body: any; auth: string }[] = [];
const payments = new Map<string, any>();
let seq = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init: any = {}) => {
  const u = String(url);
  if (!u.startsWith("https://api.razorpay.com/v1")) return realFetch(url, init);
  const path = u.replace("https://api.razorpay.com/v1", "");
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method: init.method, path, body, auth: init.headers.Authorization });
  const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status });
  if (path === "/orders") return json({ id: "order_" + ++seq, amount: body.amount, currency: body.currency });
  const m = /^\/payments\/([^/]+)(\/refund|\/capture)?$/.exec(path);
  if (m && init.method === "GET") return payments.has(m[1]) ? json(payments.get(m[1])) : json({ error: { description: "nope" } }, 400);
  if (m && m[2] === "/refund") return json({ id: "rfnd_" + ++seq, payment_id: m[1], amount: body.amount });
  if (m && m[2] === "/capture") return json({ id: m[1], status: "captured" });
  return json({ error: { description: "unexpected" } }, 404);
}) as any;

await db.ready();
const server = createApp().listen(0);
const base = `http://localhost:${(server.address() as any).port}/api`;
const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
  const r = await realFetch(base + url, { method, headers: { "Content-Type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: (await r.json()) as any };
};
const sign = (s: string, secret = "test_secret") => crypto.createHmac("sha256", secret).update(s).digest("hex");
const buyer = { firstName: "Asha", lastName: "Rao", email: "asha@example.com", phone: "9876543210", country: "India", acceptTerms: true };

const { events } = (await call("GET", "/events")).body;
let cursor = 0;
async function newHold() {
  const eventId = events[0].id;
  const { sections } = (await call("GET", `/events/${eventId}/sections`)).body;
  const map = (await call("GET", `/events/${eventId}/sections/${sections[0].code}`)).body;
  const free = map.rows.flatMap((r: any) => r.seats).filter((s: any) => s.status === "free");
  const seats = free.slice(cursor, (cursor += 2)).map((s: any) => s.label);
  const r = await call("POST", "/holds", { eventId, section: sections[0].code, seats });
  assert.equal(r.status, 201);
  return r.body.hold;
}
const capture = (orderId: string, amount: number) => {
  const id = "pay_" + ++seq;
  payments.set(id, { id, order_id: orderId, amount, currency: "INR", status: "captured", card: { last4: "1111" } });
  return id;
};
let count = 0;
const check = async (name: string, fn: () => Promise<void>) => { await fn(); console.log("  ok  " + name); count++; };
let hold: any, created: any, paymentId: string, orderNo: string;

await check("create makes a Razorpay order in paise, never returns the secret", async () => {
  hold = await newHold();
  const r = await call("POST", "/payments/create", { holdId: hold.id, ...buyer });
  assert.equal(r.status, 201);
  created = r.body;
  assert.equal(created.amount, hold.total * 100);
  assert.equal(created.keyId, "rzp_test_key");
  assert.ok(!JSON.stringify(created).includes("test_secret"));
  const c = calls.find((x) => x.path === "/orders")!;
  assert.equal(c.body.receipt, hold.id);
  assert.equal(c.auth, "Basic " + Buffer.from("rzp_test_key:test_secret").toString("base64"));
  const h = await db.get("SELECT expires_at FROM holds WHERE id = ?", [hold.id]);
  assert.ok(Number(h.expires_at) <= new Date(hold.expiresAt).getTime(), "never extended beyond the original hold");
});

await check("bad signature is rejected", async () => {
  paymentId = capture(created.razorpayOrderId, created.amount);
  const r = await call("POST", "/payments/verify", { razorpayOrderId: created.razorpayOrderId, razorpayPaymentId: paymentId, razorpaySignature: "deadbeef" });
  assert.equal(r.status, 400);
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM orders WHERE payment_provider = 'razorpay'")).n, 0);
});

await check("amount mismatch is rejected", async () => {
  const other = await newHold();
  const c = (await call("POST", "/payments/create", { holdId: other.id, ...buyer })).body;
  const pid = capture(c.razorpayOrderId, c.amount - 100);
  const r = await call("POST", "/payments/verify", { razorpayOrderId: c.razorpayOrderId, razorpayPaymentId: pid, razorpaySignature: sign(`${c.razorpayOrderId}|${pid}`) });
  assert.equal(r.status, 400);
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM orders WHERE payment_provider = 'razorpay'")).n, 0);
});

await check("good signature places exactly one order", async () => {
  const r = await call("POST", "/payments/verify", { razorpayOrderId: created.razorpayOrderId, razorpayPaymentId: paymentId, razorpaySignature: sign(`${created.razorpayOrderId}|${paymentId}`) });
  assert.equal(r.status, 201);
  assert.equal(r.body.order.tickets.length, 2);
  orderNo = r.body.order.orderNo;
});

await check("replaying the same payment does not create a second order", async () => {
  const r = await call("POST", "/payments/verify", { razorpayOrderId: created.razorpayOrderId, razorpayPaymentId: paymentId, razorpaySignature: sign(`${created.razorpayOrderId}|${paymentId}`) });
  assert.equal(r.status, 200);
  assert.equal(r.body.order.orderNo, orderNo);
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM orders WHERE payment_ref = ?", [paymentId])).n, 1);
});

const webhook = (evt: any, secret = "hook_secret", id = "evt_" + ++seq) =>
  call("POST", "/payments/webhook", evt, { "X-Razorpay-Signature": sign(JSON.stringify(evt), secret), "X-Razorpay-Event-Id": id });

await check("webhook completes a paid-but-not-returned order, idempotently", async () => {
  const h2 = await newHold();
  const c = (await call("POST", "/payments/create", { holdId: h2.id, ...buyer })).body;
  const pid = capture(c.razorpayOrderId, c.amount);
  const evt = { event: "payment.captured", payload: { payment: { entity: { id: pid, order_id: c.razorpayOrderId, amount: c.amount } } } };
  assert.equal((await webhook(evt, "wrong")).status, 400);
  assert.equal((await webhook(evt, "hook_secret", "evt_same")).body.handled, "order_created");
  assert.equal((await webhook(evt, "hook_secret", "evt_same")).body.handled, "duplicate");
  assert.equal((await webhook(evt, "hook_secret", "evt_other")).body.handled, "already_done");
  assert.equal((await db.get("SELECT COUNT(*) AS n FROM orders WHERE payment_ref = ?", [pid])).n, 1);
});

await check("refund calls Razorpay and records the refund id", async () => {
  const { refundOrder } = await import("../src/lib/orders.ts");
  assert.equal((await refundOrder(orderNo))!.status, "refunded");
  const c = calls.filter((x) => x.path === `/payments/${paymentId}/refund`);
  assert.equal(c.length, 1);
  assert.equal(c[0].body.amount, hold.total * 100);
  assert.match((await db.get("SELECT refund_id FROM payments WHERE razorpay_payment_id = ?", [paymentId])).refund_id, /^rfnd_/);
});

await check("missing keys give a clear 503", async () => {
  process.env.RAZORPAY_KEY_SECRET = "";
  const h3 = await newHold();
  assert.equal((await call("POST", "/payments/create", { holdId: h3.id, ...buyer })).status, 503);
  process.env.RAZORPAY_KEY_SECRET = "test_secret";
});

// ---- demo provider ----
process.env.PAYMENT_PROVIDER = "demo";
const card = { card: "4242 4242 4242 4242", exp: "12/39", cvc: "123" };
await check("demo: order says nothing is charged, retry returns the same order, one receipt email", async () => {
  const h = await newHold();
  const before = mailer.outbox.length;
  const a = await call("POST", "/orders", { holdId: h.id, ...buyer, ...card });
  assert.equal(a.status, 201);
  assert.match(a.body.notice, /nothing is charged/i);
  const b = await call("POST", "/orders", { holdId: h.id, ...buyer, ...card });
  assert.equal(b.body.order.orderNo, a.body.order.orderNo);
  assert.equal(mailer.outbox.length - before, 1);
  assert.ok(mailer.outbox.at(-1)!.html!.includes(a.body.order.orderNo));
  const row = await db.get("SELECT * FROM orders WHERE order_no = ?", [a.body.order.orderNo]);
  assert.ok(!JSON.stringify(row).includes("4242424242424242") && row.card_last4 === "4242");
});
await check("demo: declined test card still declines and keeps the seats held", async () => {
  const h = await newHold();
  const r = await call("POST", "/orders", { holdId: h.id, ...buyer, card: "4000 0000 0000 0002", exp: "12/39", cvc: "123" });
  assert.equal(r.status, 402);
  assert.equal((await call("GET", `/holds/${h.id}`)).body.hold.status, "active");
});

console.log(`\n${count} payment checks passed`);
server.close();
process.exit(0);
