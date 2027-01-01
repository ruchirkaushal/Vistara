// Clicks through the real website in headless Chrome: each sport's 3D view and seat list, then pay.
// Start the server first (npm run build && npm start), then: node tools/e2e.mjs [url] [screenshot folder]
import puppeteer from "puppeteer-core";

const base = process.argv[2] || "http://localhost:3000";
const shots = process.argv[3];
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 600000, args: ["--use-angle=metal", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const problems = [];
page.on("pageerror", (e) => problems.push("page: " + e.message));
page.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text() + " " + (m.location()?.url || "")));
const shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const clickText = async (text) => {
  await page.locator(`::-p-text(${text})`).click();
};

const { events } = await (await fetch(base + "/api/events")).json();
await page.goto(base, { waitUntil: "networkidle2" });
await page.waitForSelector(".evcard");
await shot("home");

for (const category of ["football", "cricket", "motorsport"]) {
  const event = events.find((e) => e.category === category);
  // 3D view: wait until the venue has loaded, then pick a free seat inside it
  await page.goto(`${base}/events/${event.id}/3d`, { waitUntil: "domcontentloaded" });
  const frame = await (await page.waitForSelector("iframe")).contentFrame();
  await frame.waitForFunction("window.VB && document.querySelector('#book, #book1')?.textContent === 'Add this seat'", { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 25000));
  await frame.evaluate(() => (document.querySelector("#best") || document.querySelector("#blocks button"))?.click());
  await new Promise((r) => setTimeout(r, 1500));
  await frame.evaluate(() => document.querySelector("#book, #book1").click());
  const picked = await page.waitForSelector(".venue-below .line", { timeout: 15000 }).then((l) => l.evaluate((x) => x.textContent), () => null);
  await shot(category + "-3d");
  console.log(category, "3D pick:", picked || "NOTHING");
  if (!picked) { problems.push(category + ": 3D seat did not reach the basket"); continue; }

  await clickText("and pay");
  await page.waitForSelector("#fullName", { timeout: 20000 });
  for (const [id, value] of Object.entries({ fullName: "Asha Rao", email: "asha@example.com", phone: "9876543210", card: "4242424242424242", exp: "12/39", cvc: "123" })) {
    await page.type("#" + id, value);
  }
  await page.click("#terms");
  await page.click("form button.btn-gold");
  await page.waitForSelector(".ticket img", { timeout: 20000 });
  await shot(category + "-ticket");
  console.log(category, "paid:", await page.$eval(".ticket h3", (h) => h.textContent));

  // seat list
  const { sections } = await (await fetch(`${base}/api/events/${event.id}/sections`)).json();
  await page.goto(`${base}/events/${event.id}`, { waitUntil: "networkidle2" });
  await shot(category + "-detail");
  await page.goto(`${base}/events/${event.id}/tickets`, { waitUntil: "networkidle2" });
  await shot(category + "-event");
  await page.goto(`${base}/events/${event.id}/seats/${sections[0].code}`, { waitUntil: "networkidle2" });
  await page.click("button.seat.free");
  await page.waitForSelector(".booking .line");
  console.log(category, "seat list pick ok");
}
console.log(problems.length ? "PROBLEMS:\n" + [...new Set(problems)].join("\n") : "No browser errors.");
await browser.close();
process.exit(problems.length ? 1 : 0);
