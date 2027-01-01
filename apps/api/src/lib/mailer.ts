// =====================================================
// mailer.ts - sends emails (login codes, order receipts, refund notices).
// With RESEND_API_KEY set it sends through Resend (POST https://api.resend.com/emails).
// Without it, each email is printed in the server log so you can test.
// Emails never block a request (use sendLater) and failures are logged WITHOUT the message body.
// =====================================================
import config from "../config.ts";

type Mail = { to: string; subject: string; text: string; html?: string };
const outbox: (Mail & { at: number })[] = []; // last emails, for tests

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// ---------- HTML (brand colours, Arial fallback, inline styles for mail clients) ----------
const FONT = "Arial,Helvetica,sans-serif";
export function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#EEF1EB;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF1EB;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;font-family:${FONT};color:#0D2A20;">
<tr><td style="background:#0D2A20;padding:20px 24px;font-size:22px;font-weight:bold;letter-spacing:2px;color:#F5B93F;">VISTARA</td></tr>
<tr><td style="padding:24px;font-size:16px;line-height:1.5;"><h1 style="margin:0 0 16px;font-size:20px;color:#0D2A20;">${esc(title)}</h1>${body}</td></tr>
<tr><td style="padding:16px 24px;background:#EEF1EB;font-size:12px;color:#0D2A20;">VISTARA · Stadium and circuit seats</td></tr>
</table></td></tr></table></body></html>`;
}
export const button = (href: string, label: string) =>
  `<p style="margin:24px 0;"><a href="${esc(href)}" style="display:inline-block;background:#F5B93F;color:#0D2A20;font-weight:bold;text-decoration:none;padding:14px 24px;border-radius:8px;">${esc(label)}</a></p>`;

export function loginCodeHtml(code: string) {
  return layout("Your login code",
    `<p>Use this code to sign in. It works for 5 minutes.</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:16px 0;color:#0D2A20;background:#EEF1EB;padding:12px 16px;border-radius:8px;display:inline-block;">${esc(code)}</p>
<p style="font-size:14px;">If you did not ask for this, you can ignore this email.</p>`);
}

export function receiptHtml(o: { name: string; orderNo: string; total: string; event: any; section: any; seats: string[] }) {
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#0D2A20;opacity:.75;width:110px;">${esc(k)}</td><td style="padding:6px 0;font-weight:bold;">${esc(v)}</td></tr>`;
  return layout("Your seats are booked",
    `<p>Hi ${esc(o.name)}, thank you for your order.</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-top:2px solid #F5B93F;margin-top:8px;">
${row("Event", o.event.title)}${row("When", o.event.when)}${row("Venue", `${o.event.venue}, ${o.event.city}`)}${row("Block", o.section.name)}${row("Seats", o.seats.join(", "))}${row("Total paid", o.total)}${row("Order number", o.orderNo)}
</table>
${button(`${config.appUrl}/order/${encodeURIComponent(o.orderNo)}`, "View your tickets")}
<p style="font-size:14px;">Entrance: ${esc(o.event.entrance)}</p>`);
}

export function refundHtml(o: { name: string; orderNo: string; total: string; eventTitle: string }) {
  return layout("Your refund is on its way",
    `<p>Hi ${esc(o.name)}, we refunded order <b>${esc(o.orderNo)}</b> for ${esc(o.eventTitle)}.</p>
<p style="font-size:20px;font-weight:bold;">${esc(o.total)}</p>
<p>The money goes back to your original payment method. Banks usually take 5 to 7 working days.</p>
${button(`${config.appUrl}/order/${encodeURIComponent(o.orderNo)}`, "View your order")}`);
}

// plain messages (no template) still get a clean branded frame
function autoHtml(m: Mail) {
  const code = /Your code is (\d{4,8})/.exec(m.text);
  if (code && /login code/i.test(m.subject)) return loginCodeHtml(code[1]);
  const paras = m.text.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  return layout(m.subject, paras);
}

// ---------- sending ----------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SENT = { attempts: 3, timeoutMs: 8000 };

async function sendViaResend(key: string, mail: Mail) {
  let last = "";
  for (let attempt = 1; attempt <= SENT.attempts; attempt++) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: config.mailFrom, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
        signal: AbortSignal.timeout(SENT.timeoutMs),
      });
      if (res.ok) return true;
      last = `HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) break; // 4xx other than 429 will not get better
      const wait = Number(res.headers.get("retry-after")) * 1000 || 500 * 2 ** (attempt - 1);
      if (attempt < SENT.attempts) await sleep(Math.min(wait, 5000));
    } catch (err: any) {
      last = err?.name === "TimeoutError" ? "timeout" : "network error";
      if (attempt < SENT.attempts) await sleep(500 * 2 ** (attempt - 1));
    }
  }
  console.error(`[email] failed (${last}) subject="${mail.subject}"`); // never the body or address
  return false;
}

async function send(input: Mail) {
  const mail = { ...input, html: input.html || autoHtml(input) };
  outbox.push({ ...mail, at: Date.now() });
  if (outbox.length > 50) outbox.shift();

  const key = process.env.RESEND_API_KEY ?? config.resendApiKey;
  if (!key) {
    console.log(`\n[email] to ${mail.to}\n[email] subject: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  await sendViaResend(key, mail);
}

// emails never block or break the request that triggered them
const sendLater = (message: Mail) => {
  send(message).catch(() => console.error("[email] unexpected failure"));
};

export { send, sendLater, outbox };
