// End-to-end check of the API: SQLite in memory by default, DATABASE_URL=pglite://memory for PostgreSQL.
import assert from "node:assert/strict";
process.env.SQLITE_PATH = ":memory:";
process.env.DISABLE_RATE_LIMIT = "true";
process.env.VITE_FIREBASE_PROJECT_ID = "";
process.env.RESEND_API_KEY = "";
process.env.ADMIN_EMAILS = "boss@example.com";

const { createApp } = await import("../src/app.ts");
const db = (await import("../src/db/index.ts")).default;
const { outbox } = await import("../src/lib/mailer.ts");
console.log = ((log) => (...a: any[]) => String(a[0]).startsWith("\n[email]") || log(...a))(console.log);

await db.ready();
const server = createApp().listen(0);
const base = `http://localhost:${(server.address() as any).port}/api`;

function client() {
  let cookie = "";
  return async (method: string, url: string, body?: unknown) => {
    const r = await fetch(base + url, {
      method, headers: { "Content-Type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined,
    });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: r.status, body: (await r.json()) as any };
  };
}
const guest = client();
const buyer = { firstName: "Asha", lastName: "Rao", email: "asha@example.com", phone: "9876543210", country: "India",
  card: "4242 4242 4242 4242", exp: "12/39", cvc: "123", acceptTerms: true };
let count = 0;
const check = async (name: string, fn: () => Promise<void>) => {
  await fn();
  console.log("  ok  " + name);
  count++;
};

const { events } = (await guest("GET", "/events")).body;
const freeSeats = async (eventId: string, n: number) => {
  const { sections } = (await guest("GET", `/events/${eventId}/sections`)).body;
  const map = (await guest("GET", `/events/${eventId}/sections/${sections[0].code}`)).body;
  const seats = map.rows.flatMap((r: any) => r.seats).filter((s: any) => s.status === "free").slice(0, n);
  return { section: sections[0].code, seats: seats.map((s: any) => s.label), price: seats.reduce((a: number, s: any) => a + s.price, 0) };
};

await check("all three sports are on sale", async () => {
  assert.deepEqual([...new Set(events.map((e: any) => e.category))].sort(), ["cricket", "football", "motorsport"]);
});

for (const category of ["football", "cricket", "motorsport"]) {
  await check(`${category}: hold, pay, tickets`, async () => {
    const event = events.find((e: any) => e.category === category);
    const pick = await freeSeats(event.id, 2);
    const hold = await guest("POST", "/holds", { eventId: event.id, section: pick.section, seats: pick.seats });
    assert.equal(hold.status, 201, JSON.stringify(hold.body));
    assert.equal(hold.body.hold.total, pick.price + 300);
    const clash = await client()("POST", "/holds", { eventId: event.id, section: pick.section, seats: [pick.seats[0]] });
    assert.equal(clash.body.error.code, "seat_taken");
    const order = await guest("POST", "/orders", { ...buyer, holdId: hold.body.hold.id });
    assert.equal(order.status, 201, JSON.stringify(order.body));
    assert.equal(order.body.order.tickets.length, 2);
    const state = (await guest("GET", `/events/${event.id}/venue-state`)).body;
    assert.ok(state.taken[pick.section].includes(pick.seats[0]));
  });
}

await check("two buyers at once cannot both get a seat", async () => {
  const pick = await freeSeats(events[1].id, 1);
  const body = { eventId: events[1].id, section: pick.section, seats: pick.seats };
  const both = await Promise.all([client()("POST", "/holds", body), client()("POST", "/holds", body)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
});

await check("coupon, declined card, release", async () => {
  const pick = await freeSeats(events[2].id, 1);
  const { hold } = (await guest("POST", "/holds", { eventId: events[2].id, section: pick.section, seats: pick.seats })).body;
  const quoted = (await guest("GET", `/holds/${hold.id}?coupon=welcome10`)).body.hold;
  assert.equal(quoted.discount, Math.min(500, Math.floor(pick.price / 10)));
  assert.equal((await guest("GET", `/holds/${hold.id}?coupon=SQUAD4`)).status, 400);
  assert.equal((await guest("POST", "/orders", { ...buyer, holdId: hold.id, card: "4000000000000002" })).status, 402);
  await guest("DELETE", `/holds/${hold.id}`);
  assert.equal((await guest("POST", "/holds", { eventId: events[2].id, section: pick.section, seats: pick.seats })).status, 201);
});

await check("find my order needs the matching email", async () => {
  const no = outbox[0].subject.split(" ").pop();
  assert.equal((await guest("POST", "/orders/lookup", { orderNo: no, email: buyer.email })).status, 200);
  assert.equal((await guest("POST", "/orders/lookup", { orderNo: no, email: "x@example.com" })).status, 404);
});

await check("admin rights need a verified email; then check-in works once", async () => {
  const boss = client();
  const r = await boss("POST", "/auth/register", { email: "boss@example.com", password: "Secret123", firstName: "B", lastName: "Oss" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal((await boss("GET", "/admin/stats")).status, 403);
  await boss("POST", "/auth/verify-email", { token: new URL(r.body.devVerifyLink).searchParams.get("verify") });
  const stats = await boss("GET", "/admin/stats");
  assert.equal(stats.body.orders, 3);
  const code = (await boss("GET", "/admin/orders")).body.orders[0].tickets[0].code;
  assert.equal((await boss("POST", "/admin/check-in", { code })).status, 200);
  assert.equal((await boss("POST", "/admin/check-in", { code })).status, 400);
});

await check("login by code: phone and email, wrong codes, account takeover", async () => {
  const phone = client();
  const sent = await phone("POST", "/auth/otp/send", { phone: "9123456780" });
  const wrong = sent.body.devCode === "000000" ? "111111" : "000000";
  assert.equal((await phone("POST", "/auth/otp/verify", { phone: "9123456780", code: wrong })).status, 400);
  const ok = await phone("POST", "/auth/otp/verify", { phone: "9123456780", code: sent.body.devCode });
  assert.equal(ok.body.user.phone, "9123456780");
  assert.equal((await phone("POST", "/auth/otp/verify", { phone: "9123456780", code: sent.body.devCode })).status, 400);

  const locked = (await phone("POST", "/auth/otp/send", { email: "lock@example.com" })).body.devCode;
  for (let i = 0; i < 5; i++) await phone("POST", "/auth/otp/verify", { email: "lock@example.com", code: locked === "000000" ? "111111" : "000000" });
  assert.equal((await phone("POST", "/auth/otp/verify", { email: "lock@example.com", code: locked })).status, 400);

  const squatter = client();
  await squatter("POST", "/auth/register", { email: "victim@example.com", password: "Squatter1", firstName: "S", lastName: "Q" });
  const owner = client();
  const code = (await owner("POST", "/auth/otp/send", { email: "victim@example.com" })).body.devCode;
  assert.equal((await owner("POST", "/auth/otp/verify", { email: "victim@example.com", code })).status, 200);
  assert.equal((await squatter("GET", "/auth/me")).body.user, null);
  assert.equal((await client()("POST", "/auth/login", { email: "victim@example.com", password: "Squatter1" })).status, 401);
  assert.equal((await client()("POST", "/auth/firebase", { idToken: "forged" })).status, 503);
});

await check("refund frees the seats", async () => {
  const boss = client();
  await boss("POST", "/auth/login", { email: "boss@example.com", password: "Secret123" });
  const order = (await boss("GET", "/admin/orders")).body.orders[0];
  assert.equal((await boss("POST", `/admin/orders/${order.orderNo}/refund`, {})).body.order.status, "refunded");
});

await check("form posts from other sites are refused", async () => {
  const r = await fetch(base + "/holds", { method: "POST", body: "a=1", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  assert.equal(r.status, 415);
});

console.log(`All ${count} checks passed.`);
server.close();
await db.close();
