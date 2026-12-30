// =====================================================
// routes/auth.js - accounts
//   POST   /api/auth/register          create an account (and log in)
//   POST   /api/auth/login             log in
//   POST   /api/auth/logout            log out this browser
//   POST   /api/auth/logout-all        log out every browser
//   GET    /api/auth/me                who is logged in ({ user: null } when nobody)
//   PATCH  /api/auth/me                change name or mobile
//   DELETE /api/auth/me                delete the account (needs the password)
//   POST   /api/auth/change-password
//   POST   /api/auth/forgot-password   email a reset link
//   POST   /api/auth/reset-password    set a new password with that link
//   POST   /api/auth/verify-email      confirm the email with the emailed link
//   POST   /api/auth/resend-verification
// =====================================================
import express from "express";
import config from "../config.ts";
import db from "../db/index.ts";
import * as auth from "../lib/auth.ts";
import { v } from "../lib/validate.ts";
import { badRequest, unauthorized, conflict } from "../lib/errors.ts";
import { rateLimit } from "../lib/rateLimit.ts";
import { sendLater } from "../lib/mailer.ts";
import { newId } from "../lib/ids.ts";
import { trustEmail } from "../lib/identity.ts";
import { showDevSecrets } from "../lib/dev.ts";

const router = express.Router();
const emailKey = (req) => req.ip + ":" + String((req.body && req.body.email) || "").toLowerCase();
const loginLimit = rateLimit({ name: "login", windowMinutes: 15, max: 10, key: emailKey });
const signupLimit = rateLimit({ name: "signup", windowMinutes: 60, max: 10 });
const emailLimit = rateLimit({ name: "email-links", windowMinutes: 60, max: 5, key: emailKey });

async function sendVerification(user) {
  const token = await auth.createAuthToken(user.id, "verify_email", 60 * 24 * 3);
  const link = `${config.appUrl}/account?verify=${token}`;
  sendLater({
    to: user.email,
    subject: "Confirm your VISTARA email",
    text: `Hi ${user.first_name},\n\nConfirm your email to see all your orders in your account:\n${link}\n\nThis link works for 3 days.`,
  });
  return link;
}

router.post("/register", signupLimit, async (req, res) => {
  const b = req.body || {};
  const email = v.email(b.email);
  const password = v.password(b.password);
  const firstName = v.firstName(b.firstName);
  const lastName = v.lastName(b.lastName);
  const phone = v.phone(b.phone, "phone", { required: false });

  const existing = await db.get("SELECT id FROM users WHERE email = ?", [email]);
  if (existing) throw conflict("An account with this email already exists. Log in instead.", "email_taken", "email");

  const now = Date.now();
  const user = {
    id: newId(), email, first_name: firstName, last_name: lastName, phone,
    role: "customer", // staff access is only given once the email is proven (see verify-email)
    email_verified: 0, created_at: now, updated_at: now,
  };
  await db.run(
    `INSERT INTO users (id, email, password_hash, first_name, last_name, phone, role, email_verified, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [user.id, email, await auth.hashPassword(password), firstName, lastName, phone, user.role, 0, now, now]
  ).catch((err) => {
    // two sign-ups with the same email at the same moment
    if (/unique|duplicate/i.test(err.message)) throw conflict("An account with this email already exists.", "email_taken", "email");
    throw err;
  });

  await auth.startSession(req, res, user.id);
  const link = await sendVerification(user);
  res.status(201).json({ user: auth.publicUser(user), ...(showDevSecrets(req) ? { devVerifyLink: link } : {}) });
});

router.post("/login", loginLimit, async (req, res) => {
  const b = req.body || {};
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (!email || !password) throw badRequest("Enter your email and password.");

  const user = await db.get("SELECT * FROM users WHERE email = ?", [email]);
  if (!user) {
    await auth.burnTime(password);
    throw unauthorized("That email and password do not match.");
  }
  if (!(await auth.checkPassword(password, user.password_hash))) throw unauthorized("That email and password do not match.");

  await auth.startSession(req, res, user.id);
  res.json({ user: auth.publicUser(user) });
});

router.post("/logout", async (req, res) => {
  await auth.endSession(req, res);
  res.json({ ok: true });
});

router.post("/logout-all", auth.requireUser, async (req, res) => {
  await db.run("DELETE FROM sessions WHERE user_id = ?", [req.user.id]);
  await auth.endSession(req, res);
  res.json({ ok: true });
});

router.get("/me", (req, res) => {
  res.json({ user: auth.publicUser(req.user) });
});

router.patch("/me", auth.requireUser, async (req, res) => {
  const b = req.body || {};
  const firstName = b.firstName === undefined ? req.user.first_name : v.firstName(b.firstName);
  const lastName = b.lastName === undefined ? req.user.last_name : v.lastName(b.lastName);
  const phone = b.phone === undefined ? req.user.phone : v.phone(b.phone, "phone", { required: false });
  await db.run("UPDATE users SET first_name = ?, last_name = ?, phone_verified = CASE WHEN phone = ? THEN phone_verified ELSE 0 END, phone = ?, updated_at = ? WHERE id = ?", [
    firstName, lastName, phone, phone, Date.now(), req.user.id,
  ]);
  const user = await db.get("SELECT * FROM users WHERE id = ?", [req.user.id]);
  res.json({ user: auth.publicUser(user) });
});

router.delete("/me", auth.requireUser, async (req, res) => {
  const password = req.body && req.body.password;
  if (!(await auth.checkPassword(password || "", req.user.password_hash))) {
    throw unauthorized("That password is not right.");
  }
  // orders stay (they are receipts and tickets), but no longer point at the account
  await db.run("DELETE FROM users WHERE id = ?", [req.user.id]);
  await auth.endSession(req, res);
  res.json({ ok: true });
});

router.post("/change-password", auth.requireUser, async (req, res) => {
  const b = req.body || {};
  if (!(await auth.checkPassword(b.currentPassword || "", req.user.password_hash))) {
    throw badRequest("Your current password is not right.", "currentPassword", "wrong_password");
  }
  const password = v.password(b.newPassword, "newPassword");
  await db.run("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", [
    await auth.hashPassword(password), Date.now(), req.user.id,
  ]);
  // log out every other browser
  await db.run("DELETE FROM sessions WHERE user_id = ? AND id <> ?", [req.user.id, req.sessionId]);
  res.json({ ok: true });
});

router.post("/forgot-password", emailLimit, async (req, res) => {
  const email = v.email((req.body || {}).email);
  const user = await db.get("SELECT * FROM users WHERE email = ?", [email]);
  let link = null;
  if (user) {
    const token = await auth.createAuthToken(user.id, "reset_password", 60);
    link = `${config.appUrl}/reset?token=${token}`;
    sendLater({
      to: user.email,
      subject: "Reset your VISTARA password",
      text: `Hi ${user.first_name},\n\nChoose a new password here:\n${link}\n\nThis link works for 1 hour. If you did not ask for it, ignore this email.`,
    });
  }
  // same answer either way, so nobody can test which emails have accounts
  res.json({
    ok: true,
    message: "If that email has an account, a reset link is on its way.",
    ...(showDevSecrets(req) && link ? { devResetLink: link } : {}),
  });
});

router.post("/reset-password", async (req, res) => {
  const b = req.body || {};
  const password = v.password(b.password);
  const userId = await auth.useAuthToken(b.token, "reset_password");
  if (!userId) throw badRequest("This reset link has expired or was already used. Ask for a new one.", "token", "bad_token");
  await db.run("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", [await auth.hashPassword(password), Date.now(), userId]);
  await db.run("DELETE FROM sessions WHERE user_id = ?", [userId]);
  await auth.startSession(req, res, userId);
  const user = await db.get("SELECT * FROM users WHERE id = ?", [userId]);
  res.json({ user: auth.publicUser(user) });
});

router.post("/verify-email", async (req, res) => {
  const userId = await auth.useAuthToken((req.body || {}).token, "verify_email");
  if (!userId) throw badRequest("This link has expired or was already used.", "token", "bad_token");
  await db.run("UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?", [Date.now(), userId]);
  const { email } = await db.get("SELECT email FROM users WHERE id = ?", [userId]);
  await trustEmail(userId, email);
  const user = await db.get("SELECT * FROM users WHERE id = ?", [userId]);
  res.json({ user: auth.publicUser(user) });
});

router.post("/resend-verification", auth.requireUser, emailLimit, async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true });
  const link = await sendVerification(req.user);
  res.json({ ok: true, ...(showDevSecrets(req) ? { devVerifyLink: link } : {}) });
});

export default router;
