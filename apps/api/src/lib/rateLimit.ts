// Slows down password guessing and order-number guessing.
// Counts requests per visitor in memory. (On several servers, use a shared store such as Redis.)
import { ApiError } from "./errors.ts";

function rateLimit({ name, windowMinutes, max, key = (req: any) => req.ip }: { name: string; windowMinutes: number; max: number; key?: (req: any) => string }) {
  const hits = new Map();
  const windowMs = windowMinutes * 60 * 1000;

  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  }, windowMs).unref();

  return (req, res, next) => {
    if (process.env.DISABLE_RATE_LIMIT === "true") return next();
    const k = name + ":" + key(req);
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.reset < now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(k, entry);
    }
    entry.count++;
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.reset - now) / 1000)));
      throw new ApiError(429, "too_many_requests", "Too many tries. Please wait a few minutes and try again.");
    }
    next();
  };
}

export { rateLimit };
