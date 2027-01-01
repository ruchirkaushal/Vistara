// Validation for the organiser's event forms. Errors use the same shape as everywhere else (400 invalid_input + field).
import { badRequest } from "./errors.ts";
import { slug } from "./ids.ts";

export const CATEGORIES = ["football", "cricket", "motorsport", "concert"] as const;
export const CREATE_STATUSES = ["on_sale", "draft"] as const;
// the three built-in venues only host their own sport
export const VENUE_SPORT: Record<string, string> = { football: "football", cricket: "cricket", racing: "motorsport" };

const DAY = 86400000;

function str(x: unknown, field: string, label: string, { min = 1, max, required = true }: { min?: number; max: number; required?: boolean }) {
  const s = typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : x == null ? "" : null;
  if (s === null) throw badRequest(`${label} must be text`, field);
  if (!s) {
    if (required) throw badRequest(`Enter ${label}`, field);
    return null;
  }
  if (s.length < min || s.length > max) throw badRequest(`${label[0].toUpperCase() + label.slice(1)} must be ${min}-${max} characters`, field);
  return s;
}

export const title = (x: unknown) => str(x, "title", "a title", { min: 3, max: 120 }) as string;
export const competition = (x: unknown) => str(x, "competition", "a competition", { min: 2, max: 80 }) as string;
export const subtitle = (x: unknown) => str(x, "subtitle", "a subtitle", { max: 120, required: false });

export function startsAt(x: unknown, { mustBeFuture = true, now = Date.now() } = {}) {
  const ms = typeof x === "number" ? x : typeof x === "string" && x.trim() ? (/^\d+$/.test(x.trim()) ? Number(x) : Date.parse(x)) : NaN;
  if (!Number.isFinite(ms)) throw badRequest("Enter the start time as a date and time, for example 2026-05-09T19:30:00+05:30", "startsAt");
  if (mustBeFuture && ms <= now) throw badRequest("The start time must be in the future", "startsAt", "past_date");
  if (ms > now + 730 * DAY) throw badRequest("The start time must be within the next two years", "startsAt", "too_far");
  return Math.round(ms);
}

export function priceFactor(x: unknown) {
  const n = typeof x === "string" && x.trim() ? Number(x) : x;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0.2 || n > 5) throw badRequest("Price factor must be a number from 0.2 to 5 (1 = standard prices)", "priceFactor");
  return Math.round(n * 100) / 100;
}

export function category(x: unknown) {
  if (!CATEGORIES.includes(x as any)) throw badRequest(`Category must be one of: ${CATEGORIES.join(", ")}`, "category");
  return x as string;
}

export function createStatus(x: unknown) {
  if (x === undefined || x === null || x === "") return "on_sale";
  if (!CREATE_STATUSES.includes(x as any)) throw badRequest("Status must be on_sale or draft", "status");
  return x as string;
}

export const eventId = (titleText: string, at: number, suffix = "") =>
  `${slug(titleText).slice(0, 60)}-${new Date(at + 5.5 * 3600000).toISOString().slice(0, 10)}${suffix}`;

// small whole numbers from a query string
export function page(q: any, { maxSize = 100, defaultSize = 100 } = {}) {
  const num = (x: unknown, d: number) => (x === undefined || x === "" ? d : Number(x));
  const size = num(q.pageSize, defaultSize);
  const p = num(q.page, 1);
  if (!Number.isInteger(size) || size < 1 || size > maxSize) throw badRequest(`pageSize must be 1-${maxSize}`, "pageSize");
  if (!Number.isInteger(p) || p < 1 || p > 100000) throw badRequest("page must be 1 or more", "page");
  return { page: p, pageSize: size, offset: (p - 1) * size };
}
