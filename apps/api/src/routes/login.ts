// Logging in without a password.
//   POST /api/auth/otp/send    { email } or { phone }   sends a 6-digit code
//   POST /api/auth/otp/verify  { email | phone, code }  logs in, creating the account the first time
//   POST /api/auth/firebase    { idToken }              Google, Apple or SMS login done by Firebase
import crypto from "node:crypto";
import express from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import config from "../config.ts";
import db from "../db/index.ts";
import * as auth from "../lib/auth.ts";
import { v } from "../lib/validate.ts";
import { ApiError, badRequest, unauthorized } from "../lib/errors.ts";
import { rateLimit } from "../lib/rateLimit.ts";
import { send } from "../lib/mailer.ts";
import { sha256 } from "../lib/ids.ts";
import { signInWith } from "../lib/identity.ts";
import { showDevSecrets } from "../lib/dev.ts";

const router = express.Router();
const targetOf = (b: any) => (b.phone ? { phone: v.phone(b.phone) as string } : { email: v.email(b.email) });
const key = (req: any) => req.ip + ":" + String(req.body?.email || req.body?.phone || "").toLowerCase();
const sendLimit = rateLimit({ name: "otp-send", windowMinutes: 15, max: 5, key });
const verifyLimit = rateLimit({ name: "otp-verify", windowMinutes: 15, max: 30 });
const hash = (target: string, code: string) => sha256(`${target}:${code}`);

router.post("/otp/send", sendLimit, async (req, res) => {
  const to = targetOf(req.body || {});
  const target = to.email || to.phone!;
  const dev = showDevSecrets(req);
  // this server has no SMS service: real text messages go through Firebase
  if (to.phone && !dev) throw new ApiError(503, "sms_not_set_up", "Phone login is not switched on yet. Please use email.");
  const now = Date.now();
  const last = await db.get("SELECT sent_at FROM otp_codes WHERE target = ?", [target]);
  if (last && now - Number(last.sent_at) < 30_000) throw new ApiError(429, "too_soon", "Please wait 30 seconds before asking for another code.");
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await db.run(
    `INSERT INTO otp_codes (target, code_hash, expires_at, sent_at, attempts) VALUES (?,?,?,?,0)
     ON CONFLICT (target) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, sent_at = excluded.sent_at, attempts = 0`,
    [target, hash(target, code), now + 5 * 60_000, now]);
  if (to.email) await send({ to: to.email, subject: "Your VISTARA login code", text: `Your code is ${code}. It works for 5 minutes. If you did not ask for it, ignore this email.` });
  const shown = dev && (to.phone || !config.resendApiKey);
  res.json({ ok: true, ...(shown ? { devCode: code } : {}) });
});

router.post("/otp/verify", verifyLimit, async (req, res) => {
  const to = targetOf(req.body || {});
  const target = to.email || to.phone!;
  const code = String(req.body?.code || "");
  if (!/^[0-9]{6}$/.test(code)) throw badRequest("Enter the 6-digit code", "code");
  // count the try first, so many guesses at once cannot slip past the limit of 5
  const tried = await db.run("UPDATE otp_codes SET attempts = attempts + 1 WHERE target = ? AND attempts < 5 AND expires_at > ?", [target, Date.now()]);
  if (!tried.changes) throw badRequest("This code has expired. Ask for a new one.", "code", "code_expired");
  const used = await db.run("DELETE FROM otp_codes WHERE target = ? AND code_hash = ?", [target, hash(target, code)]);
  if (!used.changes) throw badRequest("That code is not right.", "code", "wrong_code");
  const user = await signInWith(to);
  await auth.startSession(req, res, user.id);
  res.json({ user: auth.publicUser(user) });
});

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

router.post("/firebase", verifyLimit, async (req, res) => {
  const project = config.firebaseProjectId;
  if (!project) throw new ApiError(503, "firebase_not_set_up", "This login method is not switched on yet.");
  const token = await jwtVerify(String(req.body?.idToken || ""), googleKeys, {
    issuer: `https://securetoken.google.com/${project}`, audience: project, algorithms: ["RS256"],
  }).then((r) => r.payload as any, () => null);
  // only a login made in the last few minutes counts
  if (!token?.sub || Date.now() / 1000 - Number(token.auth_time) > 300) throw unauthorized("That login could not be verified. Please try again.");
  const email = token.email && token.email_verified ? String(token.email).toLowerCase() : undefined;
  const phone = token.phone_number ? String(token.phone_number).replace(/^\+91/, "") : undefined;
  if (!email && !phone) throw unauthorized("That account has no verified email or phone number.");
  const [firstName = "", ...rest] = String(token.name || "").split(" ");
  const user = await signInWith(email ? { email, firstName, lastName: rest.join(" ") } : { phone });
  await auth.startSession(req, res, user.id);
  res.json({ user: auth.publicUser(user) });
});

export default router;
