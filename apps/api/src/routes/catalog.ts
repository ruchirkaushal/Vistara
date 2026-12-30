// Browsing: events, sections, seats, live updates, reminders.
import express from "express";
import db from "../db/index.ts";
import * as catalog from "../lib/catalog.ts";
import config from "../config.ts";
import { subscribe } from "../lib/live.ts";
import { v } from "../lib/validate.ts";
import { newId } from "../lib/ids.ts";
import { notFound } from "../lib/errors.ts";
import { rateLimit } from "../lib/rateLimit.ts";

const router = express.Router();
const found = <T>(x: T | null) => {
  if (!x) throw notFound("We could not find that.");
  return x;
};

router.get("/events", async (req, res) => res.json({ events: await catalog.listEvents(req.query) }));
router.get("/cities", async (_req, res) => {
  const rows = await db.all("SELECT DISTINCT city FROM venues ORDER BY city");
  res.json({ cities: rows.map((r: any) => r.city) });
});
router.get("/events/:id", async (req, res) => res.json({ event: found(await catalog.getEvent(req.params.id)) }));
router.get("/events/:id/sections", async (req, res) => res.json({ sections: found(await catalog.listSections(req.params.id)) }));
router.get("/events/:id/sections/:code", async (req, res) =>
  res.json(found(await catalog.seatMap(req.params.id, req.params.code, { holdId: String(req.query.holdId || "") }))));
router.get("/events/:id/venue-state", async (req, res) => res.json(found(await catalog.venueState(req.params.id))));

router.get("/events/:id/locks", async (req, res) => res.json(found(await catalog.lockedSeats(req.params.id))));

router.get("/events/:id/live", async (req, res) => {
  const event = found(await catalog.getEvent(req.params.id));
  // Serverless functions cannot hold a connection open: 204 tells the page to poll instead.
  if (config.onVercel) return void res.status(204).end();
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
  res.write("retry: 3000\n\n");
  const stop = subscribe(event.id, (message) => res.write(message));
  const beat = setInterval(() => res.write(": beat\n\n"), 25000);
  req.on("close", () => {
    clearInterval(beat);
    stop();
  });
});

router.post("/reminders", rateLimit({ name: "reminders", windowMinutes: 60, max: 10 }), async (req, res) => {
  const email = v.email((req.body || {}).email);
  await db.run("INSERT INTO reminders (id, email, created_at) VALUES (?,?,?) ON CONFLICT DO NOTHING", [newId(), email, Date.now()]);
  res.status(201).json({ ok: true });
});

export default router;
