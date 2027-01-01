// Writes apps/web/dist/sitemap.xml with the static routes plus one URL per event from the live API.
// Usage: node tools/make-sitemap.mjs https://your-domain.com [output-file]
// Run it after deploy (then redeploy/upload the file) or whenever events change.
import fs from "node:fs";
const base = (process.argv[2] || "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) { console.error("Usage: node tools/make-sitemap.mjs https://your-domain.com [output-file]"); process.exit(1); }
const out = process.argv[3] || new URL("../apps/web/dist/sitemap.xml", import.meta.url).pathname;
const res = await fetch(base + "/api/events");
if (!res.ok) { console.error(`GET ${base}/api/events -> ${res.status}`); process.exit(1); }
const { events = [] } = await res.json();
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const urls = ["/", "/events", ...events.map((e) => `/events/${e.id}`)];
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(base + u)}</loc></url>`).join("\n")}\n</urlset>\n`;
fs.writeFileSync(out, xml);
console.log(`Wrote ${urls.length} URLs to ${out}`);
