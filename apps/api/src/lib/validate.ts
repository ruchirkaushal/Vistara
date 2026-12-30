// =====================================================
// validate.js - the server checks every box again with the same rules
// your pages use (pattern="..." in checkout.html and track.html).
// Never trust the browser: anyone can send a request without the page.
// =====================================================
import { badRequest } from "./errors.ts";

const RULES = {
  name: { re: /^[A-Za-z][A-Za-z .'\-]*$/, max: 40 },
  email: { re: /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/, max: 254 },
  phone: { re: /^[0-9]{10}$/, max: 10 },
  card: { re: /^[0-9]{4} ?[0-9]{4} ?[0-9]{4} ?[0-9]{4}$/, max: 19 },
  exp: { re: /^(0[1-9]|1[0-2]) ?\/ ?[0-9]{2}$/, max: 7 },
  cvc: { re: /^[0-9]{3}$/, max: 3 },
  orderNo: { re: /^[Vv][Ss][Tt]-[0-9]{4}-[0-9]{3}$/, max: 12 },
};

const COUNTRIES = ["India", "United States", "United Kingdom", "Germany"];

function text(value: unknown, field: string, message: string, rule?: { re: RegExp; max: number }, { required = true } = {}): any {
  const v = typeof value === "string" ? value.trim() : value == null ? "" : String(value);
  if (!v) {
    if (required) throw badRequest(message, field);
    return null;
  }
  if (rule && (v.length > rule.max || !rule.re.test(v))) throw badRequest(message, field);
  return v;
}

const v = {
  firstName: (x, f = "firstName") => text(x, f, "Enter your first name using letters only", RULES.name),
  lastName: (x, f = "lastName") => text(x, f, "Enter your last name using letters only", RULES.name),
  email: (x, f = "email") => text(x, f, "Enter an email like name@example.com", RULES.email).toLowerCase(),
  phone: (x: unknown, f = "phone", opts?: { required?: boolean }) => text(x, f, "Enter a 10-digit mobile number", RULES.phone, opts),
  card: (x) => text(x, "card", "Enter a 16-digit card number", RULES.card).replace(/ /g, ""),
  exp: (x) => text(x, "exp", "Enter the expiry as MM/YY", RULES.exp),
  cvc: (x) => text(x, "cvc", "Enter the 3-digit security code", RULES.cvc),
  orderNo: (x) => text(x, "orderNo", "Enter the order number like VST-1234-567", RULES.orderNo).toUpperCase(),
  country: (x) => {
    const c = x == null || x === "" ? "India" : String(x);
    if (!COUNTRIES.includes(c)) throw badRequest("Choose a country from the list", "country");
    return c;
  },
  password: (x, f = "password") => {
    const p = typeof x === "string" ? x : "";
    if (p.length < 8 || p.length > 128 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) {
      throw badRequest("Use at least 8 characters with at least one letter and one number", f, "weak_password");
    }
    return p;
  },
  // card works until the end of its month (same rule as checkout.js)
  notExpired: (exp, now = new Date()) => {
    const [month, year] = exp.split("/").map((s) => Number(s.trim()));
    if (new Date(2000 + year, month) <= now) throw badRequest("This card has expired.", "exp", "card_expired");
  },
  int: (x: unknown, field: string, { min = -Infinity, max = Infinity } = {}) => {
    const n = Number(x);
    if (!Number.isInteger(n) || n < min || n > max) throw badRequest(`${field} must be a whole number`, field);
    return n;
  },
};

export { v, RULES, COUNTRIES };
