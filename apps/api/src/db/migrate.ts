// Versioned migrations: numbered .sql files in db/migrations, applied in order, each recorded in schema_migrations.
// The whole run is one transaction. On PostgreSQL it starts by taking an advisory lock, so when two serverless
// instances start at the same time one waits and then finds everything already applied.
import fs from "node:fs";
import path from "node:path";
import config from "../config.ts";

const LOCK_ID = 727274001; // any fixed number: the same for every instance of this app

export function readMigrations() {
  const dir = path.join(config.apiRoot, "src", "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
  if (!files.length) throw new Error(`No migration files found in ${dir}`);
  return files.map((f) => ({ version: Number(f.split("_")[0]), name: f.replace(/\.sql$/, ""), sql: fs.readFileSync(path.join(dir, f), "utf8") }));
}

// a database made before migrations existed already has the 001 tables
async function hasLegacySchema(t: any, postgres: boolean) {
  const row = postgres
    ? await t.get("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users'")
    : await t.get("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'users'");
  return Number(row.n) > 0;
}

export async function migrate(db: any) {
  const postgres = String(db.kind).startsWith("postgres");
  const migrations = readMigrations();
  const applied: string[] = [];
  await db.tx(async (t: any) => {
    if (postgres) await t.run("SELECT pg_advisory_xact_lock(?)", [LOCK_ID]);
    await t.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at BIGINT NOT NULL)");
    const done = new Set((await t.all("SELECT version FROM schema_migrations")).map((r: any) => Number(r.version)));
    const legacy = done.size === 0 && (await hasLegacySchema(t, postgres));
    for (const m of migrations) {
      if (done.has(m.version)) continue;
      // 001 on a database that already has those tables: just record it
      if (!(m.version === 1 && legacy)) await t.exec(m.sql);
      await t.run("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?,?,?)", [m.version, m.name, Date.now()]);
      applied.push(m.name);
    }
  });
  return applied;
}
