// Reads every seat out of the 3D venue files (and builds the football ground) into
// apps/api/data/venues/*.json, so the server sells exactly the seats the 3D view shows.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import puppeteer from "puppeteer-core";

const root = path.resolve(import.meta.dirname, "..");
const pub = path.join(root, "apps/web/public/venues");
const out = path.join(root, "apps/api/data/venues");
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const server = http.createServer((req, res) => {
  const file = path.join(pub, path.basename(new URL(req.url, "http://x").pathname));
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "text/html" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"] });

for (const id of ["football", "cricket", "racing"]) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(id, e.message));
  await page.goto(`http://localhost:${server.address().port}/${id}.html?still&q=0`, { timeout: 0 });
  await page.waitForFunction("window.V3", { timeout: 300000, polling: 500 });
  const sections = await page.evaluate((id) => {
    const { S, STANDS, info } = window.V3;
    const map = new Map();
    for (let i = 0; i < S.x.length; i++) {
      const o = info(i);
      const code = String(id === "football" ? o.b.label : S.blk[i]);
      const stand = id === "football" ? o.name : STANDS[S.st[i]].name;
      if (!map.has(code)) map.set(code, { code, name: `${stand}, block ${code}`, group: stand, rows: new Map() });
      const sec = map.get(code);
      const row = S.row[i];
      const price = o.price;
      const label = (row > 25 ? "A" : "") + String.fromCharCode(65 + (row % 26));
      if (!sec.rows.has(row)) sec.rows.set(row, { label, seats: [] });
      sec.rows.get(row).seats.push({ n: S.num[i], price });
    }
    return [...map.values()].map((s) => ({ ...s, rows: [...s.rows.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]) }));
  }, id).catch((e) => { throw new Error(id + ": " + e.message); });
  // compact form: rows with one price each and runs of seat numbers
  const compact = sections.map((sec) => ({ code: sec.code, name: sec.name, group: sec.group, rows: sec.rows.map((row) => {
    const numbers = row.seats.map((x) => x.n).sort((a, b) => a - b);
    const runs = [];
    for (const n of numbers) {
      const last = runs.at(-1);
      if (last && n === last[1]) throw new Error(`${id}: seat ${sec.code} ${row.label}-${n} appears twice`);
      if (last && n === last[1] + 1) last[1] = n;
      else runs.push([n, n]);
    }
    return { l: row.label, p: row.seats[0].price, s: runs };
  }) }));
  fs.writeFileSync(path.join(out, id + ".json"), JSON.stringify(compact));
  console.log(id, compact.length, "sections,", compact.reduce((a, s) => a + s.rows.reduce((b, r) => b + r.s.reduce((c, [f, t]) => c + t - f + 1, 0), 0), 0), "seats");
  await page.close();
}
await browser.close();
server.close();
