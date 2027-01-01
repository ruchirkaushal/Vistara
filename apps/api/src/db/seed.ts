// Starting data: three venues (their seats come from data/venues/*.json) and a few events,
// dated from the coming Saturday so there is always something on sale.
import fs from "node:fs";
import path from "node:path";
import config from "../config.ts";

export const VENUES = [
  { id: "football", name: "Mumbai Football Arena", city: "Mumbai", entrance: "Gate 4, West Terrace", viewer: "football.html" },
  { id: "cricket", name: "Narendra Modi Stadium", city: "Ahmedabad", entrance: "Gate 1, Motera", viewer: "cricket.html" },
  { id: "racing", name: "Buddh International Circuit", city: "Greater Noida", entrance: "Main gate", viewer: "racing.html" },
];

// day: days after the coming Saturday. factor: price multiplier. sold: % of seats already gone.
const EVENTS = [
  ["football", "football", "Indian Super League", "Mohun Bagan SG vs East Bengal FC", "Matchweek 12", 0, "20:00", 1.3, 25],
  ["football", "football", "Indian Super League", "Mumbai City FC vs Kerala Blasters FC", "Matchweek 12", 1, "20:00", 1, 20],
  ["football", "football", "Indian Super League", "Bengaluru FC vs FC Goa", "Matchweek 13", 4, "20:00", 0.9, 22],
  ["football", "football", "Indian Super League", "Chennaiyin FC vs Northeast United FC", "Matchweek 13", 7, "20:00", 0.8, 18],
  ["football", "football", "Indian Super League", "Odisha FC vs Jamshedpur FC", "Matchweek 14", 8, "20:00", 0.8, 15],
  ["cricket", "cricket", "Indian Premier League", "Gujarat Titans vs Mumbai Indians", "Night match", 1, "19:30", 1, 45],
  ["cricket", "cricket", "Indian Premier League", "Gujarat Titans vs Chennai Super Kings", "Night match", 8, "19:30", 1.2, 55],
  ["cricket", "cricket", "Indian Premier League", "Royal Challengers Bengaluru vs Gujarat Titans", "Night match", 15, "19:30", 1.3, 50],
  ["cricket", "cricket", "Indian Premier League", "Gujarat Titans vs Sunrisers Hyderabad", "Night match", 22, "19:30", 1, 40],
  ["cricket", "cricket", "Indian Premier League", "Mumbai Indians vs Chennai Super Kings", "Night match", 29, "19:30", 1.5, 60],
  ["motorsport", "racing", "Indian Racing League", "Indian Racing League: Round 2", "Race day", 7, "14:00", 0.6, 30],
  ["motorsport", "racing", "Indian Racing League", "Indian Racing League: Round 3, Race 2", "Race day", 8, "15:00", 1, 45],
] as const;

const IST = 5.5 * 60 * 60 * 1000;

function comingSaturday(now: number) {
  const ist = new Date(now + IST);
  let add = (6 - ist.getUTCDay() + 7) % 7;
  if (add < 2) add += 7;
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add);
}

export const seatCount = (rows: { s: number[][] }[]) => rows.reduce((a, r) => a + r.s.reduce((b, [f, t]) => b + t - f + 1, 0), 0);

// demoEvents: also add the sample events (leave false in production: the organiser creates real ones).
export async function seed(db: any, { now = Date.now(), soldSeats = true, demoEvents = true } = {}) {
  await db.tx(async (t: any) => {
    for (const v of VENUES) {
      await t.run("INSERT INTO venues (id, name, city, entrance, viewer) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
        [v.id, v.name, v.city, v.entrance, v.viewer]);
      const file = path.join(config.apiRoot, "data", "venues", `${v.id}.json`);
      const sections = JSON.parse(fs.readFileSync(file, "utf8"));
      for (let i = 0; i < sections.length; i++) {
        const s = sections[i];
        const prices = s.rows.map((r: any) => r.p);
        await t.run(
          "INSERT INTO sections (venue_id, code, name, grp, seats, min_price, max_price, sort, rows_json) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
          [v.id, s.code, s.name, s.group, seatCount(s.rows), Math.min(...prices), Math.max(...prices), i, JSON.stringify(s.rows)]);
      }
    }
    if (!demoEvents) return;
    const saturday = comingSaturday(now);
    for (const [category, venue, competition, title, subtitle, day, time, factor, sold] of EVENTS) {
      const [h, m] = time.split(":").map(Number);
      const at = saturday + day * 86400000 + (h * 60 + m) * 60000 - IST;
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      await t.run(
        `INSERT INTO events (id, category, competition, title, subtitle, venue_id, starts_at, price_factor, presold_pct, status, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
        [`${slug}-${new Date(at + IST).toISOString().slice(0, 10)}`, category, competition, title, subtitle, venue, at, factor,
          soldSeats ? sold : 0, "on_sale", now]);
    }
  });
}

export async function seedIfEmpty(db: any) {
  const venues = Number((await db.get("SELECT COUNT(*) AS n FROM venues")).n);
  const sections = Number((await db.get("SELECT COUNT(*) AS n FROM sections")).n);
  if (venues > 0 && sections > 0) return false;
  // Venues and seat maps are reference data and safe to (re)insert: every insert skips rows that exist.
  // Sample events only go into a completely empty database, and never in production unless SEED_DEMO_EVENTS=true.
  await seed(db, { soldSeats: config.seedSoldSeats && config.demoData, demoEvents: venues === 0 && config.seedDemoEvents });
  return true;
}
