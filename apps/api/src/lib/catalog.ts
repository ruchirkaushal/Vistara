// Reading events, sections and seats from the database and shaping them for the website.
import config from "../config.ts";
import db from "../db/index.ts";
import type { EventSummary, SectionSummary, SeatMap, Seat } from "@vistara/shared";

const when = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: config.timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ms));

// Share of seats that count as "sold elsewhere". Always 0 in production unless DEMO_DATA=true.
const presoldPct = (e: any) => (config.demoData ? Number(e.presold_pct) || 0 : 0);

const EVENT_SELECT = `
  SELECT e.*, v.name AS venue_name, v.city, v.entrance, v.viewer,
         (SELECT MIN(s.min_price) FROM sections s WHERE s.venue_id = e.venue_id) AS base_min
    FROM events e JOIN venues v ON v.id = e.venue_id`;

export const scale = (price: number, factor: number) => Math.round((price * factor) / 50) * 50;

function eventJson(r: any): EventSummary {
  const at = Number(r.starts_at);
  return {
    id: r.id, category: r.category, competition: r.competition, title: r.title, subtitle: r.subtitle,
    venueId: r.venue_id, venue: r.venue_name, city: r.city, entrance: r.entrance, viewer: r.viewer,
    startsAt: new Date(at).toISOString(), when: when(at), status: r.status,
    onSale: r.status === "on_sale" && at > Date.now(),
    fromPrice: scale(Number(r.base_min), Number(r.price_factor)),
  };
}

// Drafts are invisible to the public; the organiser API passes { draft: true } to see them.
export async function eventRow(id: string, { draft = false } = {}) {
  return db.get(`${EVENT_SELECT} WHERE e.id = ?${draft ? "" : " AND e.status <> 'draft'"}`, [String(id || "")]);
}

export async function getEvent(id: string, opts: { draft?: boolean } = {}) {
  const r = await eventRow(id, opts);
  return r ? eventJson(r) : null;
}

export async function listEvents({ category, city, q, maxPrice, includePast }: any = {}) {
  const where: string[] = [];
  const params: unknown[] = [];
  where.push("e.status <> 'draft'");
  if (!includePast) (where.push("e.starts_at > ?", "e.status = 'on_sale'"), params.push(Date.now()));
  if (category) (where.push("e.category = ?"), params.push(String(category)));
  if (city) (where.push("v.city = ?"), params.push(String(city)));
  if (q) {
    where.push("LOWER(e.title || ' ' || e.competition || ' ' || v.name || ' ' || v.city) LIKE ?");
    params.push("%" + String(q).toLowerCase().slice(0, 80) + "%");
  }
  const sql = EVENT_SELECT + (where.length ? " WHERE " + where.join(" AND ") : "") + " ORDER BY e.starts_at ASC";
  const list = (await db.all(sql, params)).map(eventJson);
  return maxPrice ? list.filter((e: EventSummary) => e.fromPrice <= Number(maxPrice)) : list;
}

// Demo data: a fixed share of seats counts as sold elsewhere. Worked out from the seat's
// name, so nothing has to be stored for 100,000 seats.
export function presold(eventId: string, section: string, label: string, pct: number) {
  if (!pct) return false;
  let h = 2166136261;
  for (const c of `${eventId}|${section}|${label}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 100 < pct;
}

// every seat of a section with its price: label is "row-number", for example "C-12"
export function seatsOf(rowsJson: string) {
  const rows = JSON.parse(rowsJson) as { l: string; p: number; s: number[][] }[];
  return rows.map((r) => ({
    label: r.l,
    price: r.p,
    numbers: r.s.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i)),
  }));
}

// a seat is taken when it is sold, or held and the hold has not run out
async function locksOf(eventId: string, section?: string) {
  return db.all(
    `SELECT section_code, seat_label, hold_id, order_id FROM seat_locks
      WHERE event_id = ? AND (expires_at IS NULL OR expires_at > ?)${section ? " AND section_code = ?" : ""}`,
    section ? [eventId, Date.now(), section] : [eventId, Date.now()]
  );
}

export async function listSections(eventId: string): Promise<SectionSummary[] | null> {
  const e = await eventRow(eventId);
  if (!e) return null;
  const rows = await db.all("SELECT code, name, grp, seats, min_price, max_price FROM sections WHERE venue_id = ? ORDER BY sort", [e.venue_id]);
  const locked = new Map<string, number>();
  for (const l of await locksOf(eventId)) locked.set(l.section_code, (locked.get(l.section_code) || 0) + 1);
  return rows.map((s: any) => {
    const seats = Number(s.seats);
    // the presold share is an estimate here; the seat map below is exact
    const free = Math.max(0, Math.round(seats * (1 - presoldPct(e) / 100)) - (locked.get(s.code) || 0));
    return { code: s.code, name: s.name, group: s.grp, seats, free,
      minPrice: scale(Number(s.min_price), Number(e.price_factor)), maxPrice: scale(Number(s.max_price), Number(e.price_factor)) };
  });
}

export async function seatMap(eventId: string, code: string, { holdId }: { holdId?: string } = {}): Promise<SeatMap | null> {
  const e = await eventRow(eventId);
  if (!e) return null;
  const s = await db.get("SELECT * FROM sections WHERE venue_id = ? AND code = ?", [e.venue_id, String(code)]);
  if (!s) return null;
  const locks = new Map<string, any>((await locksOf(eventId, s.code)).map((l: any) => [l.seat_label, l]));
  let free = 0;
  const rows = seatsOf(s.rows_json).map((r) => {
    const price = scale(r.price, Number(e.price_factor));
    return {
      label: r.label,
      price,
      seats: r.numbers.map((number): Seat => {
        const label = `${r.label}-${number}`;
        const lock = locks.get(label);
        let status: Seat["status"] = "free";
        if (lock) status = lock.order_id ? "sold" : holdId && lock.hold_id === holdId ? "yours" : "held";
        else if (presold(e.id, s.code, label, presoldPct(e))) status = "sold";
        if (status === "free") free++;
        return { label, row: r.label, number, price, status };
      }),
    };
  });
  return {
    section: { code: s.code, name: s.name, group: s.grp, seats: Number(s.seats), free,
      minPrice: scale(Number(s.min_price), Number(e.price_factor)), maxPrice: scale(Number(s.max_price), Number(e.price_factor)) },
    rows,
  };
}

// for the 3D view: every taken seat and every price, section by section
// Only the seats held or sold right now: small enough for pages to poll.
export async function lockedSeats(eventId: string) {
  const e = await eventRow(eventId);
  if (!e) return null;
  const taken: Record<string, string[]> = {};
  for (const l of await locksOf(eventId)) (taken[l.section_code] ||= []).push(l.seat_label);
  return { taken };
}

export async function venueState(eventId: string) {
  const e = await eventRow(eventId);
  if (!e) return null;
  const sections = await db.all("SELECT code, rows_json FROM sections WHERE venue_id = ?", [e.venue_id]);
  const locked = new Set((await locksOf(eventId)).map((l: any) => `${l.section_code}|${l.seat_label}`));
  const taken: Record<string, string[]> = {};
  const prices: Record<string, Record<string, number>> = {};
  for (const s of sections) {
    prices[s.code] = {};
    for (const r of seatsOf(s.rows_json)) {
      prices[s.code][r.label] = scale(r.price, Number(e.price_factor));
      for (const n of r.numbers) {
        const label = `${r.label}-${n}`;
        if (locked.has(`${s.code}|${label}`) || presold(e.id, s.code, label, presoldPct(e))) (taken[s.code] ||= []).push(label);
      }
    }
  }
  return { taken, prices };
}
