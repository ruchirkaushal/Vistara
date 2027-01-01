// =====================================================
// payments.ts - takes and returns money.
//
// PAYMENT_PROVIDER=demo (default): nothing is charged; card 4000000000000002 is declined.
// PAYMENT_PROVIDER=razorpay: the browser pays inside Razorpay Checkout and the server
// confirms it (see lib/razorpay.ts and docs/payments.md). Card numbers never reach us.
// =====================================================
import crypto from "node:crypto";
import config from "../config.ts";
import { ApiError, badRequest } from "./errors.ts";
import { v } from "./validate.ts";

export const providerName = () => process.env.PAYMENT_PROVIDER || config.paymentProvider || "demo";

// the buyer checks shared by POST /orders and POST /payments/create
export function parseBuyer(b: any) {
  return {
    firstName: v.firstName(b.firstName),
    lastName: v.lastName(b.lastName),
    email: v.email(b.email),
    phone: v.phone(b.phone),
    country: v.country(b.country),
  };
}
export function requireTerms(b: any) {
  if (b.acceptTerms !== true) throw badRequest("Please accept the ticket terms", "terms");
}

async function charge({ amount, currency, card }: any) {
  if (providerName() !== "demo") {
    throw new ApiError(400, "use_payment_window", "Pay through the payment window (POST /api/payments/create).");
  }
  if (!(amount > 0)) throw new ApiError(400, "bad_amount", "Nothing to pay.");
  if (card.number === "4000000000000002") {
    throw new ApiError(402, "card_declined", "Your bank declined this card. Try another card.", "card");
  }
  return {
    provider: "demo",
    reference: "demo_" + crypto.randomBytes(8).toString("hex"),
    last4: card.number.slice(-4),
    amount,
    currency,
  };
}

// money back (when a match is cancelled or staff refund an order)
async function refund({ provider, reference, amount }: any) {
  if (provider === "demo" || provider === "presold") return { ok: true, reference: "refund_" + reference, amount };
  if (provider === "razorpay") {
    const rz = await import("./razorpay.ts");
    const r = await rz.refundPayment(reference, amount);
    return { ok: true, reference: r.id as string, amount };
  }
  throw new ApiError(500, "refund_not_set_up", `Refunds for "${provider}" are not connected yet.`);
}

export { charge, refund };
