import crypto from "node:crypto";

const newId = () => crypto.randomUUID();
const randomToken = () => crypto.randomBytes(32).toString("base64url");
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

// "Mumbai City FC" -> "mumbai-city-fc"
const slug = (text) =>
  String(text)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// order numbers look like VST-4471-092 (same shape your track page accepts)
const orderNumber = () =>
  "VST-" + crypto.randomInt(1000, 10000) + "-" + String(crypto.randomInt(0, 1000)).padStart(3, "0");

// ticket code printed under the QR: 12 letters/digits, no look-alikes (0/O, 1/I)
const ticketCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 12; i++) code += alphabet[crypto.randomInt(alphabet.length)];
  return code;
};

export { newId, randomToken, sha256, slug, orderNumber, ticketCode };
