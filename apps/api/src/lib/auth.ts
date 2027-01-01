// =====================================================
// auth.js - passwords, sessions and "who is asking?"
//
// Passwords: hashed with scrypt (built into Node) and a random salt.
// Sessions:  after log-in the browser gets a random token in an httpOnly
//            cookie (JavaScript on the page cannot read it). The database
//            stores only the SHA-256 of that token, so a leaked database
//            cannot be used to log in.
// =====================================================
import crypto from "node:crypto";
import { promisify } from "node:util";
import config from "../config.ts";
import db from "../db/index.ts";
import { newId, randomToken, sha256 } from "./ids.ts";
import { unauthorized, forbidden } from "./errors.ts";

const scrypt = promisify(crypto.scrypt) as (password: string, salt: Buffer, length: number, options: crypto.ScryptOptions) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

async function checkPassword(password, stored) {
  const [kind, N, r, p, salt, hash] = String(stored).split("$");
  if (kind !== "scrypt") return false;
  const expected = Buffer.from(hash, "base64");
  const key = await scrypt(String(password), Buffer.from(salt, "base64"), expected.length, {
    N: Number(N), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem,
  });
  return crypto.timingSafeEqual(key, expected);
}

// used when the email is unknown, so "wrong email" and "wrong password" take the same time
let dummyHash = null;
async function burnTime(password) {
  if (!dummyHash) dummyHash = await hashPassword("not-a-real-password-1");
  await checkPassword(password, dummyHash);
}

// ---------- cookies ----------
function cookieOptions(maxAgeMs) {
  const parts = [`Path=/`, `HttpOnly`, `Max-Age=${Math.floor(maxAgeMs / 1000)}`];
  if (config.crossSiteCookies) parts.push("SameSite=None", "Secure");
  else {
    parts.push("SameSite=Lax");
    if (config.isProd || config.onVercel) parts.push("Secure");
  }
  return parts.join("; ");
}

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null; // a broken cookie value must not crash the request
      }
    }
  }
  return null;
}

// ---------- sessions ----------
async function startSession(req, res, userId) {
  // rotation: a token that was in the browser before logging in (for example one planted by an attacker) stops working
  const old = readCookie(req, config.cookieName);
  if (old) await db.run("DELETE FROM sessions WHERE id = ?", [sha256(old)]);
  const token = randomToken();
  const now = Date.now();
  const maxAge = config.sessionDays * 24 * 60 * 60 * 1000;
  await db.run(
    "INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, user_agent, ip) VALUES (?,?,?,?,?,?,?)",
    [sha256(token), userId, now, now + maxAge, now, String(req.headers["user-agent"] || "").slice(0, 200), req.ip]
  );
  res.append("Set-Cookie", `${config.cookieName}=${token}; ${cookieOptions(maxAge)}`);
}

async function endSession(req, res) {
  const token = readCookie(req, config.cookieName);
  if (token) await db.run("DELETE FROM sessions WHERE id = ?", [sha256(token)]);
  res.append("Set-Cookie", `${config.cookieName}=; ${cookieOptions(0)}`);
}

// middleware: sets req.user when the cookie belongs to a live session
async function loadUser(req, _res, next) {
  req.user = null;
  const token = readCookie(req, config.cookieName);
  if (!token) return next();
  const sessionId = sha256(token);
  const row = await db.get(
    `SELECT s.id AS session_id, s.expires_at, s.last_seen_at, u.*
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?`,
    [sessionId]
  );
  const now = Date.now();
  if (!row || row.expires_at < now) return next();
  req.user = row;
  req.sessionId = sessionId;
  // remember when this browser was last seen (at most once an hour)
  if (now - row.last_seen_at > 60 * 60 * 1000) {
    await db.run("UPDATE sessions SET last_seen_at = ? WHERE id = ?", [now, sessionId]);
  }
  next();
}

function requireUser(req, _res, next) {
  if (!req.user) throw unauthorized();
  next();
}

function requireAdmin(req, _res, next) {
  if (!req.user) throw unauthorized();
  if (req.user.role !== "admin") throw forbidden("Only VISTARA staff can do that.");
  next();
}

// what the API shows about an account (never the password hash)
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    firstName: u.first_name,
    lastName: u.last_name,
    phone: u.phone,
    role: u.role,
    emailVerified: Boolean(u.email_verified),
    createdAt: new Date(Number(u.created_at)).toISOString(),
  };
}

// ---------- one-time links (verify email, reset password) ----------
async function createAuthToken(userId, purpose, minutes) {
  const token = randomToken();
  const now = Date.now();
  // only the newest link of each kind works
  await db.run("UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL", [now, userId, purpose]);
  await db.run("INSERT INTO auth_tokens (id, user_id, purpose, expires_at, created_at) VALUES (?,?,?,?,?)", [
    sha256(token), userId, purpose, now + minutes * 60 * 1000, now,
  ]);
  return token;
}

// returns the user id once, then the link stops working
async function useAuthToken(token, purpose) {
  if (typeof token !== "string" || token.length < 20) return null;
  const now = Date.now();
  const row = await db.get("SELECT * FROM auth_tokens WHERE id = ? AND purpose = ?", [sha256(token), purpose]);
  if (!row || row.used_at || row.expires_at < now) return null;
  const r = await db.run("UPDATE auth_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL", [now, row.id]);
  return r.changes ? row.user_id : null;
}

export {
  hashPassword, checkPassword, burnTime,
  startSession, endSession, loadUser, requireUser, requireAdmin, publicUser,
  createAuthToken, useAuthToken, newId,
};
