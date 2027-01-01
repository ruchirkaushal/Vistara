// =====================================================
// config.js - every setting in one place.
// Values come from environment variables (or a .env file next to package.json).
// See .env.example for what each one does.
// =====================================================
import path from "node:path";

// read app/.env if it exists (built into Node, no extra package needed)
try {
  process.loadEnvFile(path.join(import.meta.dirname, "..", "..", "..", ".env"));
} catch {
  /* no .env file: use the real environment */
}

const env = process.env;
const list = (value) =>
  (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const port = Number(env.PORT || 3000);
// On Vercel the bundled code lives elsewhere, so data files are found from the project root.
const onVercel = Boolean(env.VERCEL);
const isProd = env.NODE_ENV === "production";
const vercelUrl = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL;

export default {
  port,
  onVercel,
  apiRoot: onVercel ? path.join(process.cwd(), "apps", "api") : path.join(import.meta.dirname, ".."),
  isProd,
  version: env.APP_VERSION || (env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7) || env.npm_package_version || "dev",
  // how many proxies sit in front of the app (Vercel: 1). Use 0 when the app faces the internet directly.
  trustProxy: env.TRUST_PROXY === undefined ? 1 : Number.isNaN(Number(env.TRUST_PROXY)) ? false : Number(env.TRUST_PROXY),

  // Database: PostgreSQL when DATABASE_URL is set, otherwise a SQLite file (zero setup).
  databaseUrl: env.DATABASE_URL || "",
  sqlitePath: env.SQLITE_PATH || path.join(import.meta.dirname, "..", "data", "vistara.db"),
  seedSoldSeats: env.SEED_SOLD_SEATS !== "false", // show a believable share of seats as already sold
  // Demo data: fake "sold elsewhere" seats and the sample events. On for local development, off in
  // production unless you ask for it (DEMO_DATA=true / SEED_DEMO_EVENTS=true).
  demoData: !isProd || env.DEMO_DATA === "true",
  seedDemoEvents: env.SEED_DEMO_EVENTS === "true" || (!isProd && env.SEED_DEMO_EVENTS !== "false"),

  // Booking rules
  bookingFee: Number(env.BOOKING_FEE || 150), // rupees per seat
  holdMinutes: Number(env.HOLD_MINUTES || 10), // how long seats are held at checkout
  maxSeatsPerOrder: Number(env.MAX_SEATS_PER_ORDER || 10),
  currency: "INR",
  timeZone: env.TIME_ZONE || "Asia/Kolkata",

  // Accounts and sessions
  cookieName: "vst_session",
  sessionDays: Number(env.SESSION_DAYS || 30),
  crossSiteCookies: env.CROSS_SITE_COOKIES === "true", // true when the website and API are on different domains
  corsOrigins: list(env.CORS_ORIGINS), // websites on other domains allowed to call the API
  adminEmails: list(env.ADMIN_EMAILS).map((e) => e.toLowerCase()),

  // Links in emails point here
  appUrl: (env.APP_URL || (vercelUrl ? `https://${vercelUrl}` : env.NODE_ENV === "production" ? `http://localhost:${port}` : "http://localhost:5173")).replace(/\/$/, ""),

  // Email (optional). Without a key, emails are printed in the server log instead.
  resendApiKey: env.RESEND_API_KEY || "",
  mailFrom: env.MAIL_FROM || "VISTARA <tickets@vistara.example>",

  // Google, Apple and SMS login through Firebase (optional)
  firebaseProjectId: env.VITE_FIREBASE_PROJECT_ID || "",

  // Payments: "demo" takes no money. See server/lib/payments.js to plug in Razorpay or Stripe.
  paymentProvider: env.PAYMENT_PROVIDER || "demo",
};
