// =====================================================
// db/index.js - one small database layer that works with
//   * PostgreSQL (production: Neon, Supabase, Vercel Postgres, Railway...) when DATABASE_URL is set
//   * SQLite     (built into Node, a single file in app/data) otherwise
//
// Every query in the app is written once with "?" placeholders and runs on both.
//   db.all(sql, params)  -> list of rows
//   db.get(sql, params)  -> first row or undefined
//   db.run(sql, params)  -> { changes }
//   db.tx(async (t) => { ... t.run(...) ... })  -> all-or-nothing transaction
// =====================================================
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import config from "../config.ts";
import { seedIfEmpty } from "./seed.ts";
import { migrate } from "./migrate.ts";
import pg from "pg"; // a plain import, so Vercel can see the file is needed and ships it with the function

const require = createRequire(import.meta.url); // database drivers load only when used

function cleanParams(params) {
  return (params || []).map((v) => {
    if (v === undefined) return null;
    if (typeof v === "boolean") return v ? 1 : 0;
    return v;
  });
}

// "? and ?" -> "$1 and $2" for PostgreSQL
function toPostgres(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => "$" + ++i);
}

function createPostgres() {
  const { Pool, types } = pg;
  types.setTypeParser(20, (v) => Number(v)); // BIGINT and COUNT(*) as numbers
  types.setTypeParser(1700, (v) => Number(v)); // NUMERIC (SUM) as numbers

  const local = /localhost|127\.0\.0\.1/.test(config.databaseUrl);
  const pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: local || process.env.PGSSL === "disable" ? false : { rejectUnauthorized: false },
    max: Number(process.env.PG_POOL_MAX || (config.onVercel ? 3 : 5)),
  });

  const wrap = (client) => ({
    all: async (sql, p) => (await client.query(toPostgres(sql), cleanParams(p))).rows,
    get: async (sql, p) => (await client.query(toPostgres(sql), cleanParams(p))).rows[0],
    run: async (sql, p) => ({ changes: (await client.query(toPostgres(sql), cleanParams(p))).rowCount }),
    exec: async (sql) => {
      await client.query(sql);
    },
  });

  const db: any = wrap(pool);
  db.kind = "postgres";
  db.tx = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(wrap(client));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };
  db.close = () => pool.end();
  return db;
}

function createSqlite() {
  const { DatabaseSync } = require("node:sqlite");
  const file = config.sqlitePath;
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });

  const sqlite = new DatabaseSync(file);
  sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

  const statements = new Map();
  const prepare = (sql) => {
    let st = statements.get(sql);
    if (!st) {
      st = sqlite.prepare(sql);
      statements.set(sql, st);
    }
    return st;
  };

  const raw = {
    all: async (sql, p) => prepare(sql).all(...cleanParams(p)),
    get: async (sql, p) => prepare(sql).get(...cleanParams(p)),
    run: async (sql, p) => ({ changes: Number(prepare(sql).run(...cleanParams(p)).changes) }),
    exec: async (sql) => sqlite.exec(sql),
  };

  // SQLite has one connection, so transactions take turns and other queries wait for them.
  let inTx = false;
  let queue = Promise.resolve();
  const idle = async () => {
    while (inTx) await queue;
  };

  const db = {
    kind: "sqlite",
    all: async (s, p) => (await idle(), raw.all(s, p)),
    get: async (s, p) => (await idle(), raw.get(s, p)),
    run: async (s, p) => (await idle(), raw.run(s, p)),
    exec: async (s) => (await idle(), raw.exec(s)),
    tx(fn) {
      const job = queue.then(async () => {
        inTx = true;
        sqlite.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn(raw);
          sqlite.exec("COMMIT");
          return result;
        } catch (err) {
          try {
            sqlite.exec("ROLLBACK");
          } catch {
            /* already rolled back */
          }
          throw err;
        } finally {
          inTx = false;
        }
      });
      queue = job.catch(() => {});
      return job;
    },
    close: async () => sqlite.close(),
  };
  return db;
}

// For tests only: DATABASE_URL=pglite://memory runs a real PostgreSQL inside Node
// (dev dependency @electric-sql/pglite), so `npm run test:postgres` checks every query on PostgreSQL too.
function createPglite() {
  const { PGlite } = require("@electric-sql/pglite");
  const pg = new PGlite({ parsers: { 20: Number, 1700: Number } });
  const wrap = (c) => ({
    all: async (sql, p) => (await c.query(toPostgres(sql), cleanParams(p))).rows,
    get: async (sql, p) => (await c.query(toPostgres(sql), cleanParams(p))).rows[0],
    run: async (sql, p) => ({ changes: (await c.query(toPostgres(sql), cleanParams(p))).affectedRows || 0 }),
    exec: async (sql) => {
      await c.exec(sql);
    },
  });
  const db: any = wrap(pg);
  db.kind = "postgres (pglite test)";
  db.tx = (fn) => pg.transaction((t) => fn(wrap(t)));
  db.close = () => pg.close();
  return db;
}

const db: any = config.databaseUrl.startsWith("pglite:")
  ? createPglite()
  : config.databaseUrl
    ? createPostgres()
    : createSqlite();

// bring the tables up to date with the numbered files in db/migrations (safe to run every start) and add the starting data once
let readyPromise = null;
db.ready = () => {
  if (!readyPromise) {
    readyPromise = (async () => {
      await migrate(db);
      await seedIfEmpty(db);
    })().catch((err) => {
      readyPromise = null; // try again on the next request
      throw err;
    });
  }
  return readyPromise;
};

export default db;
