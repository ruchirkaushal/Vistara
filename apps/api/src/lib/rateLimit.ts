// Slows down password guessing, order-number guessing and other abuse.
// Counts live in the rate_limits table, so every serverless instance sees the same numbers
// (an in-memory counter restarts on each cold start and is useless on Vercel).
// One atomic INSERT ... ON CONFLICT per request: no read-then-write race, on SQLite, PostgreSQL and PGlite alike.
import db from "../db/index.ts";
import { ApiError } from "./errors.ts";
import { sha256 } from "./ids.ts";

const KEEP_MS = 3 * 60 * 60 * 1000; // longest window is 1 hour; rows older than 3 hours are garbage
const SWEEP_CHANCE = 0.02; // about one request in fifty tidies the table

// expired rate limits, sessions and login codes: removed opportunistically, no cron job needed
async function sweep(now: number) {
  await db.run("DELETE FROM rate_limits WHERE window_start < ?", [now - KEEP_MS]);
  await db.run("DELETE FROM sessions WHERE expires_at < ?", [now]);
  await db.run("DELETE FROM otp_codes WHERE expires_at < ?", [now - 24 * 60 * 60 * 1000]);
}

function rateLimit({ name, windowMinutes, max, key = (req: any) => req.ip }: { name: string; windowMinutes: number; max: number; key?: (req: any) => string }) {
  const windowMs = windowMinutes * 60 * 1000;

  return async (req, res, next) => {
    if (process.env.DISABLE_RATE_LIMIT === "true") return next();
    const now = Date.now();
    const k = name + ":" + sha256(String(key(req)));
    let row: { count: number; window_start: number } | undefined;
    try {
      // a new window starts when the old one has run out; otherwise the count goes up by one
      row = await db.get(
        `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN rate_limits.window_start + ? <= ? THEN 1 ELSE rate_limits.count + 1 END,
           window_start = CASE WHEN rate_limits.window_start + ? <= ? THEN ? ELSE rate_limits.window_start END
         RETURNING count, window_start`,
        [k, now, windowMs, now, windowMs, now, now]
      );
      if (Math.random() < SWEEP_CHANCE) sweep(now).catch(() => {});
    } catch (err) {
      // if the counter itself breaks, let the visitor through rather than take the whole site down
      console.error("[rateLimit] could not count", name, err);
      return next();
    }
    if (row && Number(row.count) > max) {
      const reset = Number(row.window_start) + windowMs;
      res.set("Retry-After", String(Math.max(1, Math.ceil((reset - now) / 1000))));
      throw new ApiError(429, "too_many_requests", "Too many tries. Please wait a few minutes and try again.");
    }
    next();
  };
}

export { rateLimit };
