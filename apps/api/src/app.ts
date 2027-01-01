// Puts the backend together. In production it also serves the built website.
import fs from "node:fs";
import path from "node:path";
import express from "express";
import config from "./config.ts";
import db from "./db/index.ts";
import { loadUser } from "./lib/auth.ts";
import { errorHandler, ApiError } from "./lib/errors.ts";
import { API_CSP, SITE_CSP } from "./lib/csp.ts";
import auth from "./routes/auth.ts";
import login from "./routes/login.ts";
import catalog from "./routes/catalog.ts";
import orders from "./routes/orders.ts";
import admin from "./routes/admin.ts";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN", // the 3D venue is shown in a frame on our own pages
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
    if (config.isProd) res.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  });

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Content-Security-Policy": API_CSP });
    next();
  });
  // Only websites listed in CORS_ORIGINS may call the API from another domain (with cookies).
  api.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.set({
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "600",
        Vary: "Origin",
      });
    } else if (origin) {
      res.append("Vary", "Origin");
    }
    if (req.method === "OPTIONS") return void res.status(204).end();
    next();
  });
  // Health check: answers even when the database is down, and says so. Nothing secret in it.
  api.get("/health", async (_req, res) => {
    const started = performance.now();
    try {
      await db.ready();
      await db.get("SELECT 1 AS ok");
      res.json({ ok: true, version: config.version, database: db.kind, dbLatencyMs: Math.round(performance.now() - started) });
    } catch (err) {
      console.error("[health]", err);
      res.status(503).json({ ok: false, version: config.version, database: db.kind });
    }
  });
  // Writes must be JSON. Another website cannot send that header with your cookies, which blocks CSRF.
  api.use((req, _res, next) => {
    const writes = ["POST", "PATCH", "PUT", "DELETE"].includes(req.method);
    if (writes && !/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) {
      throw new ApiError(415, "json_only", "Send the request as JSON (Content-Type: application/json).");
    }
    next();
  });
  api.use(express.json({ limit: "50kb", verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
  api.use(async (_req, _res, next) => {
    await db.ready();
    next();
  });
  api.use(loadUser);
  api.use("/auth", auth);
  api.use("/auth", login);
  api.use(catalog);
  api.use(orders);
  api.use("/admin", admin);
  api.use(() => {
    throw new ApiError(404, "not_found", "There is no such API address.");
  });
  app.use("/api", api);

  const site = path.join(import.meta.dirname, "..", "..", "web", "dist");
  if (fs.existsSync(site)) {
    app.use((_req, res, next) => {
      res.set("Content-Security-Policy", SITE_CSP);
      next();
    });
    app.use(express.static(site, { maxAge: config.isProd ? "1h" : 0 }));
    app.use((req, res, next) => (req.method === "GET" && req.accepts("html") ? res.sendFile(path.join(site, "index.html")) : next()));
  }
  app.use(errorHandler);
  return app;
}
