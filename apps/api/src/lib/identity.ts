// Turns a proven email or phone number (login code, Google, Apple) into an account.
import config from "../config.ts";
import db from "../db/index.ts";
import { newId } from "./ids.ts";

export async function signInWith({ email, phone, firstName = "", lastName = "" }: { email?: string; phone?: string; firstName?: string; lastName?: string }) {
  const now = Date.now();
  const find = () => email
    ? db.get("SELECT * FROM users WHERE email = ?", [email])
    : db.get("SELECT * FROM users WHERE phone = ? AND phone_verified = 1", [phone]);
  let user = await find();
  if (!user) {
    await db.run(
      `INSERT INTO users (id, email, first_name, last_name, phone, role, email_verified, phone_verified, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
      [newId(), email || null, firstName.slice(0, 40), lastName.slice(0, 40), phone || null, "customer", email ? 1 : 0, phone ? 1 : 0, now, now]);
    user = await find();
  } else if (email && !user.email_verified) {
    // someone signed up with this address without proving it: their password and logins stop working
    await db.run("UPDATE users SET password_hash = NULL, email_verified = 1, updated_at = ? WHERE id = ?", [now, user.id]);
    await db.run("DELETE FROM sessions WHERE user_id = ?", [user.id]);
  }
  if (email) await trustEmail(user.id, email);
  return db.get("SELECT * FROM users WHERE id = ?", [user.id]);
}

// what a proven email unlocks: staff access if listed, and earlier guest orders
export async function trustEmail(userId: string, email: string) {
  if (config.adminEmails.includes(email)) await db.run("UPDATE users SET role = 'admin' WHERE id = ?", [userId]);
  await db.run("UPDATE orders SET user_id = ? WHERE email = ? AND user_id IS NULL", [userId, email]);
}
