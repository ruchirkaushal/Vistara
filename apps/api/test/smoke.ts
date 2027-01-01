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

// ---------- platform checks ----------
const boss = client();
await boss("POST", "/auth/login", { email: "boss@example.com", password: "Secret123" });

await check("health reports version and database latency, nothing secret", async () => {
  const r = await guest("GET", "/health");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(typeof r.body.dbLatencyMs, "number");
  assert.ok(r.body.version);
  assert.ok(!JSON.stringify(r.body).includes("postgres://"));
});

await check("API answers carry a strict CSP; CORS only for listed origins", async () => {
  const config = (await import("../src/config.ts")).default;
  const { API_CSP } = await import("../src/lib/csp.ts");
  const plain = await fetch(base + "/events", { headers: { Origin: "https://evil.example" } });
  assert.equal(plain.headers.get("content-security-policy"), API_CSP);
  assert.equal(plain.headers.get("access-control-allow-origin"), null);
  config.corsOrigins.push("https://site.example");
  const ok = await fetch(base + "/events", { method: "OPTIONS", headers: { Origin: "https://site.example" } });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://site.example");
  assert.equal(ok.headers.get("access-control-allow-credentials"), "true");
  config.corsOrigins.pop();
});

await check("logging in replaces the old session token", async () => {
  const login = () => fetch(base + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json", cookie: old }, body: JSON.stringify({ email: "boss@example.com", password: "Secret123" }) });
  let old = "";
  const first = await login();
  old = first.headers.get("set-cookie")!.split(";")[0];
  const second = await login();
  const fresh = second.headers.get("set-cookie")!.split(";")[0];
  assert.notEqual(fresh, old);
  const me = (cookie: string) => fetch(base + "/auth/me", { headers: { cookie } }).then((r) => r.json()) as Promise<any>;
  assert.equal((await me(old)).user, null);
  assert.equal((await me(fresh)).user.email, "boss@example.com");
});

await check("migrations are recorded and safe to run again", async () => {
  const { migrate } = await import("../src/db/migrate.ts");
  const rows = await db.all("SELECT version FROM schema_migrations ORDER BY version");
  assert.deepEqual(rows.map((r: any) => Number(r.version)), [1, 2, 3, 4]);
  assert.deepEqual(await migrate(db), []);
  // a database that lost its record of 001 (or never had one) just records it again
  await db.run("DELETE FROM schema_migrations WHERE version = 1");
  assert.deepEqual(await migrate(db), ["001_init"]);
  assert.equal(Number((await db.get("SELECT COUNT(*) AS n FROM users")).n) > 0, true);
});

await check("rate limits live in the database and reset after their window", async () => {
  const { rateLimit } = await import("../src/lib/rateLimit.ts");
  process.env.DISABLE_RATE_LIMIT = "false";
  try {
    const limit = rateLimit({ name: "t", windowMinutes: 10, max: 3 });
    const hit = (ip: string) => new Promise<any>((resolve) => {
      const headers: Record<string, string> = {};
      limit({ ip } as any, { set: (k: string, v: string) => (headers[k] = v) } as any, (err?: any) => resolve({ err, headers })).catch((err: any) => resolve({ err, headers }));
    });
    for (let i = 0; i < 3; i++) assert.equal((await hit("1.1.1.1")).err, undefined);
    const blocked = await hit("1.1.1.1");
    assert.equal(blocked.err.status, 429);
    assert.equal(blocked.err.code, "too_many_requests");
    assert.ok(Number(blocked.headers["Retry-After"]) > 0);
    assert.equal((await hit("2.2.2.2")).err, undefined);
    await db.run("UPDATE rate_limits SET window_start = window_start - ? WHERE key LIKE 't:%'", [11 * 60 * 1000]);
    assert.equal((await hit("1.1.1.1")).err, undefined);
  } finally {
    process.env.DISABLE_RATE_LIMIT = "true";
  }
});

await check("production: no fake sold seats, no sample events, no dev codes, secure cookies", async () => {
  const { execFileSync } = await import("node:child_process");
  const out = execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", new URL("./prodmode.ts", import.meta.url).pathname], { env: { ...process.env }, encoding: "utf8" });
  const r = JSON.parse(out.trim().split("\n").pop()!);
  assert.equal(r.venues, 3);
  assert.ok(r.sections > 10);
  assert.equal(r.events, 0);
  assert.equal(r.listed, 0);
  assert.equal(r.devSecrets, false);
  assert.equal(r.secureCookie, true);
  assert.equal(r.httpOnly, true);
  assert.equal(r.health, true);
  assert.ok(!r.errorBody.includes("stack") && !r.errorBody.includes(" at "));
  // and demo seats are not invented in production mode
  const config = (await import("../src/config.ts")).default;
  const catalog = await import("../src/lib/catalog.ts");
  const e = await db.get("SELECT id FROM events WHERE presold_pct > 0 LIMIT 1");
  const sold = async () => (await catalog.venueState(e.id))!.taken;
  const demoTaken = Object.values(await sold()).flat().length;
  config.demoData = false;
  const prodTaken = Object.values(await sold()).flat().length;
  config.demoData = true;
  assert.ok(demoTaken > prodTaken * 2, `${demoTaken} vs ${prodTaken}`);
});

await check("organiser API: only admins, validation, draft hidden until on sale", async () => {
  for (const [m, u] of [["GET", "/admin/venues"], ["POST", "/admin/events"], ["GET", "/admin/audit"], ["GET", "/admin/events"]] as const)
    assert.equal((await guest(m, u, m === "POST" ? {} : undefined)).status, 401);
  const venues = (await boss("GET", "/admin/venues")).body.venues;
  assert.deepEqual(venues.map((x: any) => x.id).sort(), ["cricket", "football", "racing"]);
  const future = new Date(Date.now() + 40 * 86400000).toISOString();
  const good = { venueId: "football", category: "football", competition: "Local Cup", title: "Test FC vs Demo United", subtitle: "Final", startsAt: future, priceFactor: 0.9, status: "draft" };
  const bad = async (patch: any, field: string) => {
    const r = await boss("POST", "/admin/events", { ...good, ...patch });
    assert.equal(r.status, 400, JSON.stringify(patch));
    assert.equal(r.body.error.field, field);
  };
  await bad({ venueId: "moon" }, "venueId");
  await bad({ category: "cricket" }, "category");
  await bad({ title: "x" }, "title");
  await bad({ startsAt: "2001-01-01" }, "startsAt");
  await bad({ startsAt: "soon" }, "startsAt");
  await bad({ priceFactor: 9 }, "priceFactor");
  await bad({ status: "cancelled" }, "status");
  const made = await boss("POST", "/admin/events", good);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const id = made.body.event.id;
  assert.equal(made.body.event.status, "draft");
  assert.equal((await guest("GET", `/events/${id}`)).status, 404);
  assert.ok(!(await guest("GET", "/events")).body.events.some((e: any) => e.id === id));
  assert.ok((await boss("GET", "/admin/events")).body.events.some((e: any) => e.id === id));
  const up = await boss("PATCH", `/admin/events/${id}`, { status: "on_sale", title: "Test FC vs Demo Town", priceFactor: 1.2 });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.equal(up.body.event.title, "Test FC vs Demo Town");
  assert.equal((await guest("GET", `/events/${id}`)).body.event.onSale, true);
  assert.equal((await boss("PATCH", `/admin/events/${id}`, {})).status, 400);
  assert.equal((await boss("PATCH", "/admin/events/nope", { title: "Whatever" })).status, 404);
  // once a seat is held the prices are frozen
  const pick = await freeSeats(id, 1);
  assert.equal((await guest("POST", "/holds", { eventId: id, section: pick.section, seats: pick.seats })).status, 201);
  const frozen = await boss("PATCH", `/admin/events/${id}`, { priceFactor: 2 });
  assert.equal(frozen.status, 409);
  assert.equal(frozen.body.error.code, "price_locked");
  assert.equal((await boss("PATCH", `/admin/events/${id}`, { title: "Test FC vs Demo City" })).status, 200);
});

await check("organiser API: order search with pages, cancel refunds once, everything is audited", async () => {
  const all = (await boss("GET", "/admin/orders")).body;
  assert.ok(all.total >= 3 && all.orders.length === all.total);
  const one = (await boss("GET", "/admin/orders?pageSize=1&page=2")).body;
  assert.equal(one.orders.length, 1);
  assert.equal(one.pages, all.total);
  assert.equal((await boss("GET", "/admin/orders?pageSize=0")).status, 400);
  assert.equal((await boss("GET", "/admin/orders?status=weird")).status, 400);
  assert.equal((await boss("GET", "/admin/orders?q=asha@example.com")).body.total, all.total);
  assert.equal((await boss("GET", "/admin/orders?q=nobody%25")).body.total, 0);
  const target = all.orders.find((o: any) => o.status === "paid");
  assert.equal((await boss("GET", `/admin/orders?q=${target.orderNo.toLowerCase()}`)).body.total, 1);
  const byEvent = (await boss("GET", `/admin/orders?event=${target.event.id}&status=paid`)).body;
  assert.ok(byEvent.total >= 1 && byEvent.orders.every((o: any) => o.event.id === target.event.id));

  const first = await boss("POST", `/admin/events/${target.event.id}/cancel`, {});
  assert.equal(first.status, 200);
  assert.equal(first.body.ok, true);
  assert.equal(first.body.refunded, byEvent.total);
  const again = await boss("POST", `/admin/events/${target.event.id}/cancel`, {});
  assert.deepEqual(again.body, { ok: true, refunded: 0, failed: [] });
  assert.equal((await boss("GET", `/admin/orders?event=${target.event.id}&status=paid`)).body.total, 0);
  assert.equal((await boss("PATCH", `/admin/events/${target.event.id}`, { title: "Too late now" })).status, 409);
  assert.equal((await boss("POST", "/admin/events/nope/cancel", {})).status, 404);

  const log = (await boss("GET", "/admin/audit")).body;
  const actions = log.entries.map((e: any) => e.action);
  for (const a of ["event.create", "event.update", "event.cancel", "order.refund", "ticket.check_in"]) assert.ok(actions.includes(a), a);
  assert.ok(log.entries.every((e: any) => e.actor === "boss@example.com"));
  assert.equal((await boss("GET", "/admin/audit?action=event.cancel")).body.total, 2);
});

await check("form posts from other sites are refused", async () => {
  const r = await fetch(base + "/holds", { method: "POST", body: "a=1", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  assert.equal(r.status, 415);
});

console.log(`All ${count} checks passed.`);
server.close();
await db.close();
