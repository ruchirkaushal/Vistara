// =====================================================
// mailer.js - sends emails (order receipts, verify email, reset password).
// With RESEND_API_KEY set it sends through Resend (resend.com, free tier).
// Without it, each email is printed in the server log so you can test.
// To use another service, change only the send() function.
// =====================================================
import config from "../config.ts";

const outbox = []; // last emails, for tests

async function send({ to, subject, text }) {
  outbox.push({ to, subject, text, at: Date.now() });
  if (outbox.length > 50) outbox.shift();

  if (!config.resendApiKey) {
    console.log(`\n[email] to ${to}\n[email] subject: ${subject}\n${text}\n`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: config.mailFrom, to: [to], subject, text }),
    });
    if (!res.ok) console.error("[email] failed:", res.status, await res.text());
  } catch (err) {
    console.error("[email] failed:", err.message);
  }
}

// emails never block or break the request that triggered them
const sendLater = (message) => {
  send(message).catch((err) => console.error("[email]", err));
};

export { send, sendLater, outbox };
