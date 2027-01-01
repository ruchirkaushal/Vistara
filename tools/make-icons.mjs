// Renders the PNG app icons, favicon.ico and og-image.jpg from apps/web/public/favicon.svg using headless Chrome.
// Run: node tools/make-icons.mjs   (CHROME_PATH overrides the browser)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
const pub = new URL("../apps/web/public/", import.meta.url).pathname;
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const svg = fs.readFileSync(pub + "favicon.svg", "utf8");
const inner = svg.replace(/<\/?svg[^>]*>/g, "").replace(/<rect[^>]*\/>/, "");
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
const shot = async (html, w, h, file, opts = {}) => {
  await page.setViewport({ width: w, height: h });
  await page.setContent(`<style>html,body{margin:0}</style>${html}`, { waitUntil: "load", timeout: 60000 });
  await page.evaluate(() => document.fonts.ready); await new Promise((r) => setTimeout(r, 150));
  const buf = await page.screenshot({ type: opts.jpeg ? "jpeg" : "png", quality: opts.jpeg, omitBackground: !!opts.transparent });
  fs.writeFileSync(pub + file, buf);
  return buf;
};
const icon = (s) => `<img src="data:image/svg+xml;utf8,${encodeURIComponent(svg)}" width="${s}" height="${s}" style="display:block">`;
await shot(icon(192), 192, 192, "icon-192.png", { transparent: true });
await shot(icon(512), 512, 512, "icon-512.png", { transparent: true });
// apple-touch: full-bleed square (iOS rounds it itself)
const bleed = (s, pad) => `<div style="width:${s}px;height:${s}px;background:#0D2A20;display:grid;place-items:center"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${s * pad}" height="${s * pad}">${inner}</svg></div>`;
await shot(bleed(180, 0.92), 180, 180, "apple-touch-icon.png");
await shot(bleed(512, 0.7), 512, 512, "icon-maskable-512.png"); // content inside the 80% safe zone
const p32 = await shot(icon(32), 32, 32, "_f32.png", { transparent: true });
const p48 = await shot(icon(48), 48, 48, "_f48.png", { transparent: true });
fs.unlinkSync(pub + "_f32.png"); fs.unlinkSync(pub + "_f48.png");
const ico = Buffer.alloc(6 + 32); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(2, 4);
[[p32, 32], [p48, 48]].forEach(([b, s], i) => { const o = 6 + i * 16; ico[o] = s; ico[o + 1] = s; ico.writeUInt16LE(1, o + 4); ico.writeUInt16LE(32, o + 6); ico.writeUInt32LE(b.length, o + 8); });
let off = ico.length; const head = Buffer.from(ico);
[p32, p48].forEach((b, i) => head.writeUInt32LE(off + (i ? p32.length : 0), 6 + i * 16 + 12));
fs.writeFileSync(pub + "favicon.ico", Buffer.concat([head, p32, p48]));
// share image
const img = (f) => `data:image/jpeg;base64,${fs.readFileSync(pub + "images/" + f).toString("base64")}`;
const og = `<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:#0D2A20;font-family:'Archivo','Arial Black',sans-serif">
<img src="${img("overview.jpg")}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.55">
<div style="position:absolute;inset:0;background:linear-gradient(90deg,#0D2A20 8%,rgba(13,42,32,.75) 55%,rgba(13,42,32,.2))"></div>
<div style="position:absolute;left:80px;top:80px;width:96px;height:96px">${icon(96)}</div>
<div style="position:absolute;left:80px;top:250px;color:#EEF1EB;font-size:120px;font-weight:800;letter-spacing:10px">VISTARA</div>
<div style="position:absolute;left:84px;top:400px;color:#F5B93F;font-size:44px;font-weight:700;width:980px;line-height:1.2;white-space:nowrap">See the game from the right seat.</div>
<div style="position:absolute;left:84px;top:540px;color:#EEF1EB;font-size:28px;opacity:.85">Football · Cricket · Motorsport — 3D seat views</div></div>`;
const buf = await shot(og, 1200, 630, "og-image.jpg", { jpeg: 72 });
console.log("og bytes", buf.length);
await browser.close();
