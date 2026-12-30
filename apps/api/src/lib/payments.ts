// =====================================================
// payments.js - takes the money for an order.
//
// "demo" (the default) works like your current checkout: nothing is charged.
// It only checks the card details look right. Test cards:
//   4242 4242 4242 4242  -> paid
//   4000 0000 0000 0002  -> declined (to test the error message)
//
// Going live: card numbers must never touch your own server (PCI rules).
// Use the provider's checkout on the page (Razorpay Checkout or Stripe
// Payment Element), which gives you a payment id. Then replace charge()
// below with a call that confirms that payment id with the provider's API
// and returns { provider, reference }. Nothing else in the backend changes.
// =====================================================
import crypto from "node:crypto";
import config from "../config.ts";
import { ApiError } from "./errors.ts";

async function charge({ amount, currency, card }) {
  if (config.paymentProvider !== "demo") {
    throw new ApiError(500, "payment_not_set_up", `Payment provider "${config.paymentProvider}" is not connected yet.`);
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
async function refund({ provider, reference, amount }) {
  if (provider === "demo" || provider === "presold") return { ok: true, reference: "refund_" + reference, amount };
  throw new ApiError(500, "refund_not_set_up", `Refunds for "${provider}" are not connected yet.`);
}

export { charge, refund };
