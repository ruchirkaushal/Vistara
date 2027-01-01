// Child process of smoke.ts: starts the app with NODE_ENV=production and prints what a fresh production database looks like.
process.env.NODE_ENV = "production";
process.env.DISABLE_RATE_LIMIT = "true";
process.env.ADMIN_EMAILS = "";
process.env.RESEND_API_KEY = "";
process.env.VITE_FIREBASE_PROJECT_ID = "";
delete process.env.SEED_DEMO_EVENTS;
delete process.env.DEMO_DATA;
process.env.SQLITE_PATH = ":memory:";
const { createApp } = await import("../src/app.ts");
const db = (await import("../src/db/index.ts")).default;
await db.ready();
const server = createApp().listen(0);
const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
const post = (url: string, body: unknown) =>
  fetch(base + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const count = async (t: string) => Number((await db.get(`SELECT COUNT(*) AS n FROM ${t}`)).n);

const otp = await (await post("/auth/otp/send", { email: "someone@example.com" })).json();
const reg = await post("/auth/register", { email: "new@example.com", password: "Secret123", firstName: "N", lastName: "U" });
const regBody: any = await reg.json();
const forgot: any = await (await post("/auth/forgot-password", { email: "new@example.com" })).json();
const health: any = await (await fetch(base + "/health")).json();
const events: any = await (await fetch(base + "/events")).json();
const bad = await fetch(base + "/nope");
console.log(JSON.stringify({
  venues: await count("venues"), sections: await count("sections"), events: await count("events"),
  listed: events.events.length,
  devSecrets: Boolean(otp.devCode || regBody.devVerifyLink || forgot.devResetLink),
  secureCookie: /;\s*Secure/i.test(reg.headers.get("set-cookie") || ""),
  httpOnly: /;\s*HttpOnly/i.test(reg.headers.get("set-cookie") || ""),
  health: health.ok, errorBody: JSON.stringify(await bad.json()),
}));
server.close();
await db.close();
